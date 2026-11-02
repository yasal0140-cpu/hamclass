import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { containsProhibitedPublicText } from 'shared';

@Injectable()
export default class ReviewService {
  constructor(private prisma: PrismaService) {}

  async create(
    bookingId: string,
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

    if (booking.tutorId !== tutorId) {
      throw new BadRequestException('Not your booking');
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
      where: { tutorId },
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

  async findByBooking(bookingId: string) {
    return this.prisma.review.findUnique({
      where: { bookingId },
    });
  }
}
