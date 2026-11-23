import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import AdService from '../ad/ad.service';
import NotificationService from '../notification/notification.service';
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

/**
 * Booking statuses that reserve the tutor's time, matching the DB exclusion
 * constraint `Booking_tutor_time_no_overlap` (ACCEPTED, CONFIRMED,
 * PAYMENT_PENDING, PAID, COMPLETED, DISPUTED in SQL). Availability pre-checks
 * must use exactly this list; a narrower list lets a conflicting booking
 * through the pre-check only to crash on the constraint with a 500.
 */
const TUTOR_BUSY_STATUSES = [
  'accepted',
  'confirmed',
  'payment_pending',
  'paid',
  'completed',
  'disputed',
] as const;

/** True when a failed write hit the tutor-overlap exclusion constraint. */
function isTutorOverlapError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Booking_tutor_time_no_overlap') || message.includes('23P01')
  );
}

@Injectable()
export default class BookingService {
  constructor(
    private prisma: PrismaService,
    private adService: AdService,
    private notificationService: NotificationService,
    @Optional() private settings?: SettingsService,
  ) {}

  async createBooking(
    learnerId: string,
    adId: string,
    startTimeInput: Date | string,
    endTimeInput: Date | string,
    message?: string,
  ) {
    const startTime = new Date(startTimeInput);
    const endTime = new Date(endTimeInput);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('A valid start and end time are required');
    }
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException('End time must be after start time');
    }
    if (startTime < new Date()) {
      throw new BadRequestException('Start time must be in the future');
    }

    // Only published ads can receive new booking requests
    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'published') {
      throw new BadRequestException(
        'Ad not found or not available for booking',
      );
    }

    // Block own-ad requests
    if (ad.userId === learnerId) {
      throw new BadRequestException('You cannot book your own ad');
    }

    // Calculate price (price per hour * hours)
    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal, commissionPercent);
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
            message: message || null,
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async getPricePreview(
    adId: string,
    startTimeInput: Date | string,
    endTimeInput: Date | string,
  ) {
    const startTime = new Date(startTimeInput);
    const endTime = new Date(endTimeInput);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('A valid start and end time are required');
    }
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException('End time must be after start time');
    }

    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'published') {
      throw new BadRequestException(
        'Ad not found or not available for booking',
      );
    }

    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal, commissionPercent);

    return {
      pricePerHour: ad.pricePerHour,
      hours: Math.ceil(hours),
      priceTotal,
      commission,
      tutorShare,
    };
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
            status: { in: [...TUTOR_BUSY_STATUSES] },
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
    ).catch((error) => {
      // Two concurrent accepts can both pass the pre-check above; the DB
      // exclusion constraint is the final arbiter. Surface it as 409.
      if (isTutorOverlapError(error)) {
        throw new ConflictException(
          'Tutor already has a booking during this time',
        );
      }
      throw error;
    });
  }

  async counterPropose(
    bookingId: string,
    tutorId: string,
    counterStartTime: Date | string,
    counterEndTime: Date | string,
    counterPrice: number,
  ) {
    return this.prisma.$transaction(
      async (transaction) => {
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) throw new NotFoundException('Booking not found');

        // Only tutor can counter-propose
        if (booking.tutorId !== tutorId) {
          throw new ForbiddenException('Only the tutor can counter-propose');
        }

        const startTime = new Date(counterStartTime);
        const endTime = new Date(counterEndTime);
        if (
          Number.isNaN(startTime.getTime()) ||
          Number.isNaN(endTime.getTime())
        ) {
          throw new BadRequestException('Invalid counter-propose times');
        }
        if (endTime.getTime() <= startTime.getTime()) {
          throw new BadRequestException('End time must be after start time');
        }
        if (startTime < new Date()) {
          throw new BadRequestException('Start time must be in the future');
        }

        // Check tutor availability for new time
        const conflict = await transaction.booking.findFirst({
          where: {
            id: { not: booking.id },
            tutorId,
            status: { in: [...TUTOR_BUSY_STATUSES] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        });
        if (conflict) {
          throw new BadRequestException(
            'Tutor already has a booking during the proposed time',
          );
        }

        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'counter_propose',
          'tutor',
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'pending' },
          data: {
            status: bookingStatusFromState(transition.state),
            counterStartTime: startTime,
            counterEndTime: endTime,
            counterPrice,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking is no longer pending');
        }
        return transaction.booking.findUnique({ where: { id: bookingId } });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async acceptCounterPropose(bookingId: string, learnerId: string) {
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) throw new NotFoundException('Booking not found');

        if (booking.learnerId !== learnerId) {
          throw new ForbiddenException(
            'Only the learner can accept the counter-proposal',
          );
        }
        if (booking.status !== 'counter_proposed') {
          throw new BadRequestException('No active counter-proposal to accept');
        }
        if (
          !booking.counterStartTime ||
          !booking.counterEndTime ||
          booking.counterPrice === null
        ) {
          throw new BadRequestException('Counter-proposal details are missing');
        }
        const counterStart = booking.counterStartTime;
        const counterEnd = booking.counterEndTime;
        const counterPrice = booking.counterPrice;

        // Check tutor availability for counter time
        const conflict = await transaction.booking.findFirst({
          where: {
            id: { not: booking.id },
            tutorId: booking.tutorId,
            status: { in: [...TUTOR_BUSY_STATUSES] },
            startTime: { lt: counterEnd },
            endTime: { gt: counterStart },
          },
        });
        if (conflict) {
          throw new BadRequestException(
            'Tutor no longer has availability for the proposed time',
          );
        }

        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'accept',
          'learner',
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'counter_proposed' },
          data: {
            status: bookingStatusFromState(transition.state),
            startTime: counterStart,
            endTime: counterEnd,
            priceTotal: counterPrice,
            commission: Math.round((counterPrice * commissionPercent) / 100),
            tutorShare:
              counterPrice - Math.round((counterPrice * commissionPercent) / 100),
            counterStartTime: null,
            counterEndTime: null,
            counterPrice: null,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking state changed unexpectedly');
        }
        return transaction.booking.findUnique({ where: { id: bookingId } });
      },
      { isolationLevel: 'Serializable' },
    ).catch((error) => {
      if (isTutorOverlapError(error)) {
        throw new ConflictException(
          'Tutor already has a booking during this time',
        );
      }
      throw error;
    });
  }

  async declineCounterPropose(bookingId: string, actorId: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) throw new NotFoundException('Booking not found');

        const actor = this.bookingActor(booking, actorId);
        if (actor !== 'learner' && actor !== 'tutor') {
          throw new ForbiddenException(
            'Only participants can decline the counter-proposal',
          );
        }
        if (booking.status !== 'counter_proposed') {
          throw new BadRequestException(
            'No active counter-proposal to decline',
          );
        }

        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'decline',
          actor,
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'counter_proposed' },
          data: {
            status: bookingStatusFromState(transition.state),
            counterStartTime: null,
            counterEndTime: null,
            counterPrice: null,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking state changed unexpectedly');
        }
        return transaction.booking.findUnique({ where: { id: bookingId } });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async setSessionLink(
    bookingId: string,
    tutorId: string,
    sessionLink: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { ad: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.tutorId !== tutorId) {
      throw new ForbiddenException('Only the tutor can set the session link');
    }

    // Only for online/hybrid paid bookings
    if (!['online', 'both'].includes(booking.ad.deliveryMode)) {
      throw new BadRequestException(
        'Session link only allowed for online or hybrid bookings',
      );
    }
    if (booking.status !== 'paid') {
      throw new BadRequestException(
        'Session link can only be set for paid bookings',
      );
    }

    // Validate HTTPS URL
    try {
      const url = new URL(sessionLink);
      if (url.protocol !== 'https:') {
        throw new BadRequestException('Session link must use HTTPS');
      }
    } catch {
      throw new BadRequestException('Invalid session link URL');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { sessionLink },
    });
  }

  async confirmCompletion(bookingId: string, learnerId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.learnerId !== learnerId) {
      throw new ForbiddenException('Only the learner can confirm completion');
    }

    if (booking.status !== 'completed') {
      throw new BadRequestException(
        'Booking must be completed before confirming',
      );
    }

    if (booking.learnerConfirmedAt) {
      throw new BadRequestException('Completion already confirmed');
    }

    // Can only confirm after scheduled end time
    const now = new Date();
    if (now < booking.endTime) {
      throw new BadRequestException(
        'Can only confirm completion after the scheduled end time',
      );
    }

    const confirmed = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { learnerConfirmedAt: new Date() },
    });

    // One-time reminder to rate the class (stopped automatically once a
    // review exists, the booking is disputed, or the learner already rated).
    await this.notificationService.create(
      learnerId,
      'review',
      'زمان ثبت نظر فرا رسید',
      'می‌توانید از صفحه کلاس خود به این کلاس امتیاز بدهید.',
    );

    return confirmed;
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

      // Determine event based on timing and actor
      let event: BookingEvent;
      const actor = this.bookingActor(booking, actorId);

      if (hoursUntilStart < 0) {
        // Class already started - no-show dispute
        event = 'dispute';
      } else if (hoursUntilStart < 24) {
        // Late cancellation
        event = 'cancel';
      } else {
        // Early cancellation
        event = 'cancel';
      }

      const transition = this.transitionBooking(
        bookingStateFromStatus(booking.status),
        event,
        actor,
      );
      if (transition.idempotent) return booking;

      let refundAmount = booking.priceTotal;
      let tutorRelease = booking.commission;
      if (hoursUntilStart >= 0 && hoursUntilStart < 24) {
        // Late cancellation: 50% refund, 50% tutor release (no commission)
        refundAmount = Math.round(booking.priceTotal * 0.5);
        tutorRelease = Math.round(booking.commission * 0.5);
      } else if (hoursUntilStart < 0) {
        // No-show: tutor gets full share, learner gets nothing
        refundAmount = 0;
        tutorRelease = booking.priceTotal;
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

  // Tutor inbox: bookings where tutor is the tutor
  async getTutorInbox(
    tutorId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (tutorId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own inbox');
    }
    return this.prisma.booking.findMany({
      where: {
        tutorId,
        status: {
          in: [
            'pending',
            'counter_proposed',
            'confirmed',
            'payment_pending',
            'paid',
          ],
        },
      },
      include: {
        learner: { select: { id: true, name: true, username: true } },
        ad: {
          include: {
            user: { select: { name: true, username: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Learner sent requests: bookings where learner is the learner
  async getLearnerSentRequests(
    learnerId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (learnerId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own requests');
    }
    return this.prisma.booking.findMany({
      where: { learnerId },
      include: {
        ad: {
          include: {
            user: { select: { name: true, username: true, university: true } },
          },
        },
        tutor: { select: { id: true, name: true, username: true } },
        review: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Auto-expire pending and counter_proposed bookings
  async expireOldBookings(hours: number = 48) {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const bookings = await this.prisma.booking.findMany({
      where: {
        status: { in: ['pending', 'counter_proposed'] },
        createdAt: { lt: cutoff },
      },
    });

    for (const booking of bookings) {
      await this.prisma.$transaction(async (transaction) => {
        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'expire',
          'system',
        );
        if (!transition.idempotent) {
          await transaction.booking.update({
            where: { id: booking.id },
            data: { status: bookingStatusFromState(transition.state) },
          });
        }
      });
    }

    return { expired: bookings.length };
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
