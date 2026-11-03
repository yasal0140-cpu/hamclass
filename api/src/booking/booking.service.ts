import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import AdService from '../ad/ad.service';
import { calculateClassAmounts } from 'shared';

@Injectable()
export default class BookingService {
  constructor(
    private prisma: PrismaService,
    private adService: AdService,
  ) {}

  async createBooking(
    learnerId: string,
    adId: string,
    startTime: Date,
    endTime: Date,
  ) {
    // Check if ad exists and is active
    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'active') {
      throw new BadRequestException('Ad not found or inactive');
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

  async confirmBooking(bookingId: string) {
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
        if (booking.status === 'confirmed') {
          return booking;
        }
        if (booking.status !== 'pending') {
          throw new BadRequestException('Booking cannot be accepted');
        }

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
          data: { status: 'confirmed' },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking is no longer pending');
        }
        return transaction.booking.findUnique({ where: { id: bookingId } });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async completeBooking(bookingId: string) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'completed' },
    });
  }

  async cancelBooking(bookingId: string, hoursBeforeStart: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { ad: true },
    });

    if (!booking) {
      throw new BadRequestException('Booking not found');
    }

    // Check cancellation policy: >=24 hours before start gets full refund
    const now = new Date();
    const timeDiff = booking.endTime.getTime() - now.getTime();
    const hoursUntilStart = timeDiff / (1000 * 60 * 60);

    let refundAmount = booking.priceTotal;
    let tutorRelease = booking.commission; // tutor gets commission back if canceled early
    let status = 'cancelled';

    if (hoursUntilStart >= 24) {
      // Full refund
      status = 'cancelled';
    } else if (hoursUntilStart >= 0) {
      // Later cancellation: 50% refund, 50% tutor release, without commission
      refundAmount = Math.round(booking.priceTotal * 0.5);
      tutorRelease = Math.round(booking.commission * 0.5);
      status = 'cancelled';
    } else {
      // After class start: use dispute only
      status = 'disputed';
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status, refundAmount, tutorRelease },
    });
  }

  async getBooking(bookingId: string) {
    return this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        learner: { select: { id: true, name: true, username: true } },
        tutor: { select: { id: true, name: true, username: true } },
        ad: { include: { user: { select: { name: true, username: true } } } },
      },
    });
  }

  async getUserBookings(userId: string, role: 'learner' | 'tutor') {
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
}
