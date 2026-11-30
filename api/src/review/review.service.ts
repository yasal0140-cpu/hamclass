import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { containsProhibitedPublicText } from 'shared';
import { hasPermission } from '../auth/permissions';

export const REVIEW_EDIT_WINDOW_DAYS = 7;

export type ReviewStats = {
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

@Injectable()
export default class ReviewService {
  constructor(
    private prisma: PrismaService,
    @Optional() private analytics?: AnalyticsService,
  ) {}

  private validateRating(rating: unknown): number {
    if (
      !Number.isInteger(rating) ||
      (rating as number) < 1 ||
      (rating as number) > 5
    ) {
      throw new BadRequestException('Rating must be an integer from 1 to 5');
    }
    return rating as number;
  }

  private editDeadline(createdAt: Date): Date {
    return new Date(
      createdAt.getTime() + REVIEW_EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );
  }

  async create(
    bookingId: string,
    actorId: string,
    tutorId: string,
    rating: number,
    comment?: string,
  ) {
    const validRating = this.validateRating(rating);
    if (comment && containsProhibitedPublicText(comment)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    // Check if booking exists and is completed
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { ad: { select: { courseTitle: true } } },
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

    if (booking.status === 'disputed') {
      throw new BadRequestException('Disputed bookings cannot be reviewed');
    }

    if (booking.status !== 'completed') {
      throw new BadRequestException('Can only review completed bookings');
    }

    // Check if already reviewed (one review per booking, enforced by the
    // database unique constraint as well)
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
        rating: validRating,
        comment,
        adId: booking.adId,
        courseSnapshot: booking.ad?.courseTitle ?? null,
      },
    });

    await this.analytics?.track('review_submitted', {
      eventKey: `review-submitted:${review.id}`,
    });

    return review;
  }

  async update(
    reviewId: string,
    actorId: string,
    rating: number,
    comment?: string,
  ) {
    const validRating = this.validateRating(rating);
    if (comment && containsProhibitedPublicText(comment)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const review = await transaction.review.findUnique({
        where: { id: reviewId },
        include: {
          booking: { select: { learnerId: true } },
        },
      });
      if (!review) {
        throw new NotFoundException('Review not found');
      }
      if (review.booking.learnerId !== actorId) {
        throw new ForbiddenException('Only the review author can edit it');
      }
      if (review.deletedAt || review.status !== 'visible') {
        throw new BadRequestException('This review can no longer be edited');
      }
      const deadline = this.editDeadline(review.createdAt);
      if (new Date() > deadline) {
        throw new BadRequestException(
          'The seven-day review edit window has passed',
        );
      }

      // Preserve the previous content for moderation before overwriting.
      await transaction.reviewRevision.create({
        data: {
          reviewId: review.id,
          actorId,
          rating: review.rating,
          comment: review.comment,
        },
      });

      return transaction.review.update({
        where: { id: review.id },
        data: { rating: validRating, comment },
        include: { revisions: { orderBy: { createdAt: 'asc' } } },
      });
    });
  }

  async getEligibility(bookingId: string, actorId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        learnerId: true,
        tutorId: true,
        status: true,
        review: { select: { id: true, createdAt: true, rating: true } },
      },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    if (booking.learnerId !== actorId) {
      throw new ForbiddenException('Only the learner can review this booking');
    }
    if (booking.review) {
      return {
        eligible: false,
        reason: 'already_reviewed',
        tutorId: booking.tutorId,
        reviewId: booking.review.id,
        rating: booking.review.rating,
        editDeadline: this.editDeadline(booking.review.createdAt),
      };
    }
    if (booking.status === 'disputed') {
      return { eligible: false, reason: 'disputed', tutorId: booking.tutorId };
    }
    if (booking.status !== 'completed') {
      return {
        eligible: false,
        reason: 'not_completed',
        tutorId: booking.tutorId,
      };
    }
    return { eligible: true, reason: null, tutorId: booking.tutorId };
  }

  async getTutorStats(tutorId: string): Promise<ReviewStats> {
    const reviews = await this.prisma.review.findMany({
      where: { tutorId, status: 'visible', deletedAt: null },
      select: { rating: true },
    });

    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let total = 0;
    for (const review of reviews) {
      if (review.rating >= 1 && review.rating <= 5) {
        distribution[review.rating as 1 | 2 | 3 | 4 | 5] += 1;
        total += review.rating;
      }
    }
    const count = reviews.length;
    const average = count > 0 ? Math.round((total / count) * 10) / 10 : 0;
    return { average, count, distribution };
  }

  async findVisibleByTutor(tutorId: string) {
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

  async findByTutor(tutorId: string) {
    return this.findVisibleByTutor(tutorId);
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
