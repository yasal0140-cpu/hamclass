import { BadRequestException, ForbiddenException } from '@nestjs/common';
import ReviewService from './review.service';

describe('ReviewService ownership', () => {
  const prisma = {
    booking: { findUnique: jest.fn() },
    review: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
  };
  const service = new ReviewService(prisma as any);
  const completedBooking = {
    id: 'booking-1',
    learnerId: 'learner-1',
    tutorId: 'tutor-1',
    status: 'completed',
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
      },
    });
  });

  it('prevents a learner from reviewing a different tutor', async () => {
    prisma.booking.findUnique.mockResolvedValue(completedBooking);

    await expect(
      service.create('booking-1', 'learner-1', 'other-tutor', 5),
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
