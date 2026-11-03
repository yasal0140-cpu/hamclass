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

    // Check if user already has a booking for this ad
    const existingBooking = await this.prisma.booking.findFirst({
      where: { adId, learnerId },
    });

    if (existingBooking) {
      throw new BadRequestException('You already have a booking for this ad');
    }

    // Calculate price (price per hour * hours)
    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal);
    const learner = await this.prisma.user.findUnique({
      where: { id: learnerId },
      select: { id: true, name: true, username: true },
    });

    if (!learner) {
      throw new BadRequestException('Learner not found');
    }

    const booking = await this.prisma.booking.create({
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

    return booking;
  }

  async confirmBooking(bookingId: string) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'confirmed' },
    });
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
