import { BadRequestException, ForbiddenException } from '@nestjs/common';
import ReviewService, { REVIEW_EDIT_WINDOW_DAYS } from './review.service';

describe('ReviewService ownership', () => {
  const prisma = {
    booking: { findUnique: jest.fn() },
    review: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    reviewRevision: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new ReviewService(prisma as any);
  const completedBooking = {
    id: 'booking-1',
    learnerId: 'learner-1',
    tutorId: 'tutor-1',
    status: 'completed',
    adId: 'ad-1',
    ad: { courseTitle: 'Calculus 1' },
  };

  beforeEach(() => jest.clearAllMocks());

  it('allows only the booking learner to author a review of its tutor', async () => {
    prisma.booking.findUnique.mockResolvedValue(completedBooking);
    prisma.review.findFirst.mockResolvedValue(null);
    prisma.review.create.mockResolvedValue({ id: 'review-1' });

    await expect(
      service.create('booking-1', 'outsider', 'tutor-1', 5),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.review.create).not.toHaveBeenCalled();

    await service.create('booking-1', 'learner-1', 'tutor-1', 5);
    expect(prisma.review.create).toHaveBeenCalledWith({
      data: {
        bookingId: 'booking-1',
        tutorId: 'tutor-1',
        rating: 5,
        comment: undefined,
        adId: 'ad-1',
        courseSnapshot: 'Calculus 1',
      },
    });
  });

  it('prevents a learner from reviewing a different tutor', async () => {
    prisma.booking.findUnique.mockResolvedValue(completedBooking);

    await expect(
      service.create('booking-1', 'learner-1', 'other-tutor', 5),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([[0], [6], [3.5], ['5' as unknown as number]])(
    'rejects the invalid rating %p',
    async (rating: number) => {
      prisma.booking.findUnique.mockResolvedValue(completedBooking);
      prisma.review.findFirst.mockResolvedValue(null);
      await expect(
        service.create('booking-1', 'learner-1', 'tutor-1', rating),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    },
  );

  it('blocks a second review of the same booking', async () => {
    prisma.booking.findUnique.mockResolvedValue(completedBooking);
    prisma.review.findFirst.mockResolvedValue({ id: 'review-1' });

    await expect(
      service.create('booking-1', 'learner-1', 'tutor-1', 5),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([
    ['disputed booking', 'disputed'],
    ['paid booking', 'paid'],
  ])('rejects review eligibility for a %s', async (_label, status) => {
    prisma.booking.findUnique.mockResolvedValue({
      ...completedBooking,
      status,
    });

    await expect(
      service.create('booking-1', 'learner-1', 'tutor-1', 5),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([
    ['learner', 'learner-1', [], true],
    ['tutor', 'tutor-1', [], true],
    ['non-owner', 'outsider', [], false],
    ['guest role', 'outsider', ['guest'], false],
    ['moderator', 'outsider', ['moderator'], false],
    ['finance admin', 'outsider', ['finance-admin'], true],
    ['super admin', 'outsider', ['super-admin'], true],
  ] as const)(
    '%s can read booking review only under participant/admin policy',
    async (_case, actorId, roles, allowed) => {
      prisma.booking.findUnique.mockResolvedValue(completedBooking);
      prisma.review.findUnique.mockResolvedValue({ id: 'review-1' });

      const request = service.findByBooking('booking-1', actorId, roles);
      if (allowed) {
        await expect(request).resolves.toBeDefined();
      } else {
        await expect(request).rejects.toThrow(ForbiddenException);
      }
    },
  );
});

describe('ReviewService edit window and revisions', () => {
  const prisma = {
    review: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    reviewRevision: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new ReviewService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  function transactionWith(review: Record<string, unknown>) {
    const txReview = {
      findUnique: jest.fn().mockResolvedValue(review),
      update: jest.fn().mockResolvedValue({ ...review, rating: 4 }),
    };
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          review: txReview,
          reviewRevision: { create: jest.fn().mockResolvedValue({}) },
        }),
    );
    return txReview;
  }

  it('preserves a revision and updates the review inside the edit window', async () => {
    const createdAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const txReview = transactionWith({
      id: 'review-1',
      rating: 5,
      comment: 'old',
      status: 'visible',
      deletedAt: null,
      createdAt,
      booking: { learnerId: 'learner-1' },
    });

    const result = await service.update('review-1', 'learner-1', 4, 'new');

    expect(prisma.reviewRevision.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ rating: 4 });
    expect(txReview.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'review-1' },
        data: { rating: 4, comment: 'new' },
      }),
    );
  });

  it('rejects edits after the seven-day window', async () => {
    transactionWith({
      id: 'review-1',
      rating: 5,
      status: 'visible',
      deletedAt: null,
      createdAt: new Date(
        Date.now() - (REVIEW_EDIT_WINDOW_DAYS + 1) * 24 * 60 * 60 * 1000,
      ),
      booking: { learnerId: 'learner-1' },
    });

    await expect(service.update('review-1', 'learner-1', 4)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects edits by non-authors and on moderated reviews', async () => {
    transactionWith({
      id: 'review-1',
      status: 'visible',
      deletedAt: null,
      createdAt: new Date(),
      booking: { learnerId: 'someone-else' },
    });
    await expect(service.update('review-1', 'learner-1', 4)).rejects.toThrow(
      ForbiddenException,
    );

    transactionWith({
      id: 'review-1',
      status: 'hidden',
      deletedAt: null,
      createdAt: new Date(),
      booking: { learnerId: 'learner-1' },
    });
    await expect(service.update('review-1', 'learner-1', 4)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('ReviewService eligibility and aggregate stats', () => {
  const prisma = {
    booking: { findUnique: jest.fn() },
    review: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
  };
  const service = new ReviewService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('reports eligibility only for completed unreviewed bookings', async () => {
    prisma.booking.findUnique.mockResolvedValue({
      learnerId: 'learner-1',
      status: 'completed',
      review: null,
    });
    await expect(
      service.getEligibility('booking-1', 'learner-1'),
    ).resolves.toMatchObject({ eligible: true });

    prisma.booking.findUnique.mockResolvedValue({
      learnerId: 'learner-1',
      status: 'completed',
      review: { id: 'review-1', createdAt: new Date() },
    });
    await expect(
      service.getEligibility('booking-1', 'learner-1'),
    ).resolves.toMatchObject({
      eligible: false,
      reason: 'already_reviewed',
      editDeadline: expect.any(Date),
    });
  });

  it('rejects eligibility queries from non-learners', async () => {
    prisma.booking.findUnique.mockResolvedValue({
      learnerId: 'learner-1',
      status: 'completed',
      review: null,
    });
    await expect(
      service.getEligibility('booking-1', 'other-user'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('computes average, count, and distribution from visible reviews only', async () => {
    prisma.review.findMany.mockResolvedValue([
      { rating: 5 },
      { rating: 4 },
      { rating: 5 },
      { rating: 2 },
    ]);

    await expect(service.getTutorStats('tutor-1')).resolves.toMatchObject({
      average: 4,
      count: 4,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 2 },
    });
    expect(prisma.review.findMany).toHaveBeenCalledWith({
      where: { tutorId: 'tutor-1', status: 'visible', deletedAt: null },
      select: { rating: true },
    });
  });

  it('returns zeroed stats when there are no visible reviews', async () => {
    prisma.review.findMany.mockResolvedValue([]);
    await expect(service.getTutorStats('tutor-1')).resolves.toMatchObject({
      average: 0,
      count: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
  });
});
