import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import AdService from '../ad/ad.service';
import { hasPermission } from '../auth/permissions';
import { calculateClassAmounts } from 'shared';
import {
  BookingActor,
  BookingEvent,
  BookingTransitionError,
  bookingStateFromStatus,
  bookingStatusFromState,
  transitionBooking,
} from './booking.machine';

@Injectable()
export default class BookingService {
  constructor(
    private prisma: PrismaService,
    private adService: AdService,
  ) {}

  async createBooking(
    learnerId: string,
    adId: string,
    startTimeInput: Date | string,
    endTimeInput: Date | string,
  ) {
    const startTime = new Date(startTimeInput);
    const endTime = new Date(endTimeInput);
    if (
      Number.isNaN(startTime.getTime()) ||
      Number.isNaN(endTime.getTime())
    ) {
      throw new BadRequestException('A valid start and end time are required');
    }
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException('End time must be after start time');
    }

    // Only published ads can receive new booking requests
    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'published') {
      throw new BadRequestException('Ad not found or not available for booking');
    }

    // Calculate price (price per hour * hours)
    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal);
    return this.prisma.$transaction(
      async (transaction) => {
        const existingBooking = await transaction.booking.findFirst({
          where: { adId, learnerId },
        });
        if (existingBooking) {
          throw new BadRequestException(
            'You already have a booking for this ad',
          );
        }

        const learner = await transaction.user.findUnique({
          where: { id: learnerId },
          select: { id: true, name: true, username: true },
        });
        if (!learner) {
          throw new BadRequestException('Learner not found');
        }

        return transaction.booking.create({
          data: {
            learnerId,
            tutorId: ad.userId,
            adId,
            status: 'pending',
            startTime,
            endTime,
            priceTotal,
            commission,
            tutorShare,
            commissionPolicySnapshot: {
              version: 'mvp-12-percent-v1',
              rateBps: 1200,
              currency: 'IRR',
            },
            learnerSnapshot: learner,
            tutorSnapshot: {
              id: ad.user.id,
              name: ad.user.name,
              username: ad.user.username,
            },
            adSnapshot: {
              id: ad.id,
              courseTitle: ad.courseTitle,
              universityId: ad.universityId,
              deliveryMode: ad.deliveryMode,
              pricePerHour: ad.pricePerHour,
            },
            priceSnapshot: {
              currency: 'IRR',
              amount: priceTotal,
              commission,
              tutorShare,
            },
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async confirmBooking(bookingId: string, actorId?: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) {
          throw new BadRequestException('Booking not found');
        }
        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'accept',
          this.bookingActor(booking, actorId),
        );
        if (transition.idempotent) return booking;

        await transaction.$queryRaw`
          SELECT "id" FROM "User" WHERE "id" = ${booking.tutorId}::uuid FOR UPDATE
        `;
        const conflict = await transaction.booking.findFirst({
          where: {
            id: { not: booking.id },
            tutorId: booking.tutorId,
            status: { in: ['confirmed', 'completed', 'disputed'] },
            startTime: { lt: booking.endTime },
            endTime: { gt: booking.startTime },
          },
        });
        if (conflict) {
          throw new BadRequestException(
            'Tutor already has a booking during this time',
          );
        }

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'pending' },
          data: { status: bookingStatusFromState(transition.state) },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking is no longer pending');
        }
        return transaction.booking.findUnique({ where: { id: bookingId } });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async completeBooking(bookingId: string, actorId?: string) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
      const booking = await transaction.booking.findUnique({
        where: { id: bookingId },
      });
      if (!booking) throw new BadRequestException('Booking not found');
      const transition = this.transitionBooking(
        bookingStateFromStatus(booking.status),
        'complete',
        this.bookingActor(booking, actorId),
      );
      if (transition.idempotent) return booking;
      return transaction.booking.update({
        where: { id: bookingId },
        data: { status: bookingStatusFromState(transition.state) },
      });
    });
  }

  async cancelBooking(bookingId: string, actorId?: string) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
      const booking = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: { ad: true },
      });

      if (!booking) throw new BadRequestException('Booking not found');

      const now = new Date();
      const hoursUntilStart =
        (booking.startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
      const event: BookingEvent = hoursUntilStart < 0 ? 'dispute' : 'cancel';
      const transition = this.transitionBooking(
        bookingStateFromStatus(booking.status),
        event,
        this.bookingActor(booking, actorId),
      );
      if (transition.idempotent) return booking;

      let refundAmount = booking.priceTotal;
      let tutorRelease = booking.commission;
      if (hoursUntilStart >= 0 && hoursUntilStart < 24) {
        refundAmount = Math.round(booking.priceTotal * 0.5);
        tutorRelease = Math.round(booking.commission * 0.5);
      }

      return transaction.booking.update({
        where: { id: bookingId },
        data: {
          status: bookingStatusFromState(transition.state),
          refundAmount,
          tutorRelease,
        },
      });
    });
  }

  async getBooking(
    bookingId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        learner: { select: { id: true, name: true, username: true } },
        tutor: { select: { id: true, name: true, username: true } },
        ad: { include: { user: { select: { name: true, username: true } } } },
      },
    });
    if (!booking) throw new BadRequestException('Booking not found');
    if (
      booking.learnerId !== actorId &&
      booking.tutorId !== actorId &&
      !hasPermission(roles, 'bookings:read')
    ) {
      throw new ForbiddenException('You are not a participant in this booking');
    }
    return booking;
  }

  async getUserBookings(
    userId: string,
    role: 'learner' | 'tutor',
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (userId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own bookings');
    }
    if (role === 'learner') {
      return this.prisma.booking.findMany({
        where: { learnerId: userId },
        include: {
          ad: {
            include: {
              user: {
                select: { name: true, username: true, university: true },
              },
            },
          },
          review: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      return this.prisma.booking.findMany({
        where: { tutorId: userId },
        include: {
          learner: { select: { id: true, name: true, username: true } },
          ad: true,
          review: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    }
  }

  private bookingActor(
    booking: { learnerId: string; tutorId: string },
    actorId?: string,
  ): BookingActor {
    if (!actorId) return 'system';
    if (actorId === booking.learnerId) return 'learner';
    if (actorId === booking.tutorId) return 'tutor';
    throw new BadRequestException('Actor is not a booking participant');
  }

  private transitionBooking(
    state: ReturnType<typeof bookingStateFromStatus>,
    event: BookingEvent,
    actor: BookingActor,
  ) {
    try {
      return transitionBooking(state, event, actor);
    } catch (error) {
      if (error instanceof BookingTransitionError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
