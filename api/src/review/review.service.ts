import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { containsProhibitedPublicText } from 'shared';
import { hasPermission } from '../auth/permissions';

@Injectable()
export default class ReviewService {
  constructor(private prisma: PrismaService) {}

  async create(
    bookingId: string,
    actorId: string,
    tutorId: string,
    rating: number,
    comment?: string,
  ) {
    if (comment && containsProhibitedPublicText(comment)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    // Check if booking exists and is completed
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new BadRequestException('Booking not found');
    }

    if (booking.learnerId !== actorId) {
      throw new ForbiddenException('Only the learner can review this booking');
    }

    if (booking.tutorId !== tutorId) {
      throw new BadRequestException('Review must name the booking tutor');
    }

    if (booking.status !== 'completed') {
      throw new BadRequestException('Can only review completed bookings');
    }

    // Check if already reviewed
    const existingReview = await this.prisma.review.findFirst({
      where: { bookingId },
    });

    if (existingReview) {
      throw new BadRequestException('Already reviewed this booking');
    }

    const review = await this.prisma.review.create({
      data: {
        bookingId,
        tutorId,
        rating,
        comment,
      },
    });

    return review;
  }

  async findByTutor(tutorId: string) {
    return this.prisma.review.findMany({
      where: { tutorId, status: 'visible', deletedAt: null },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByBooking(
    bookingId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { learnerId: true, tutorId: true },
    });
    if (!booking) return null;
    if (
      booking.learnerId !== actorId &&
      booking.tutorId !== actorId &&
      !hasPermission(roles, 'bookings:read')
    ) {
      throw new ForbiddenException('You are not a participant in this booking');
    }
    return this.prisma.review.findUnique({
      where: { bookingId, status: 'visible', deletedAt: null },
    });
  }
}
