import { BadRequestException } from '@nestjs/common';
import BookingService from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import AdService from '../ad/ad.service';

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
  },
  booking: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
};

const mockAdService = {
  findById: jest.fn(),
};

describe('BookingService', () => {
  let service: BookingService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrismaService.$queryRaw.mockResolvedValue([]);
    mockPrismaService.$transaction.mockImplementation(
      async (callback: (transaction: typeof mockPrismaService) => unknown) =>
        callback(mockPrismaService),
    );

    service = new BookingService(
      mockPrismaService as any,
      mockAdService as any,
    );
  });

  it('allows only one concurrent acceptance for overlapping tutor time', async () => {
    const startTime = new Date('2026-01-15T10:00:00Z');
    const endTime = new Date('2026-01-15T11:00:00Z');
    const rows = [
      {
        id: 'booking-1',
        learnerId: 'learner-1',
        tutorId: 'tutor-1',
        status: 'pending',
        startTime,
        endTime,
      },
      {
        id: 'booking-2',
        learnerId: 'learner-2',
        tutorId: 'tutor-1',
        status: 'pending',
        startTime,
        endTime,
      },
    ];
    mockPrismaService.booking.findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: {
          id: { not: string };
          tutorId: string;
          startTime: { lt: Date };
          endTime: { gt: Date };
        };
      }) =>
        rows.find(
          (booking) =>
            booking.id !== where.id.not &&
            booking.tutorId === where.tutorId &&
            ['confirmed', 'completed', 'disputed'].includes(booking.status) &&
            booking.startTime < where.startTime.lt &&
            booking.endTime > where.endTime.gt,
        ),
    );
    mockPrismaService.booking.updateMany.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { id: string; status: string };
        data: { status: string };
      }) => {
        const booking = rows.find((item) => item.id === where.id);
        const conflict = rows.find(
          (item) =>
            item.id !== where.id &&
            item.tutorId === rows[0].tutorId &&
            ['confirmed', 'completed', 'disputed'].includes(item.status) &&
            item.startTime < endTime &&
            item.endTime > startTime,
        );
        if (!booking || booking.status !== where.status || conflict) {
          return { count: 0 };
        }
        booking.status = data.status;
        return { count: 1 };
      },
    );
    mockPrismaService.booking.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) =>
        rows.find((booking) => booking.id === where.id),
    );

    const results = await Promise.allSettled([
      service.confirmBooking('booking-1', 'tutor-1'),
      service.confirmBooking('booking-2', 'tutor-1'),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects booking acceptance by a non-tutor participant', async () => {
    mockPrismaService.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      learnerId: 'learner-1',
      tutorId: 'tutor-1',
      status: 'pending',
      startTime: new Date('2026-01-15T10:00:00Z'),
      endTime: new Date('2026-01-15T11:00:00Z'),
    });

    await expect(
      service.confirmBooking('booking-1', 'learner-1'),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrismaService.booking.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['learner owner', 'learner-1', [], true],
    ['tutor owner', 'tutor-1', [], true],
    ['non-owner', 'other-user', [], false],
    ['guest', 'other-user', ['guest'], false],
    ['user', 'other-user', ['user'], false],
    ['moderator', 'other-user', ['moderator'], false],
    ['finance admin', 'other-user', ['finance-admin'], true],
    ['super admin', 'other-user', ['super-admin'], true],
  ] as const)(
    '%s can only read bookings according to ownership and role',
    async (_case, actorId, roles, allowed) => {
      mockPrismaService.booking.findUnique.mockResolvedValue({
        id: 'booking-1',
        learnerId: 'learner-1',
        tutorId: 'tutor-1',
        status: 'confirmed',
      });

      const request = service.getBooking('booking-1', actorId, roles);
      if (allowed) {
        await expect(request).resolves.toMatchObject({ id: 'booking-1' });
      } else {
        await expect(request).rejects.toThrow();
      }
    },
  );

  it('does not allow listing another user bookings without finance permission', async () => {
    await expect(
      service.getUserBookings('other-user', 'learner', 'learner-1', ['user']),
    ).rejects.toThrow();
    expect(mockPrismaService.booking.findMany).not.toHaveBeenCalled();
  });

  describe('createBooking', () => {
    const ad = {
      id: 'ad_1',
      userId: 'tutor_1',
      status: 'published',
      pricePerHour: 500000,
      user: { id: 'tutor_1', name: 'Tutor', username: 'tutor' },
      courseTitle: 'Calculus',
      universityId: 'university_1',
      deliveryMode: 'online',
    };

    it('should create a booking with correct commission calculation', async () => {
      mockAdService.findById.mockResolvedValue(ad);
      mockPrismaService.booking.findFirst.mockResolvedValue(null);
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'learner_1',
        name: 'Learner',
        username: 'learner',
      });
      mockPrismaService.booking.create.mockResolvedValue({
        id: 'booking_1',
        learnerId: 'learner_1',
        tutorId: 'tutor_1',
        adId: 'ad_1',
        status: 'pending',
        priceTotal: 1000000,
        commission: 120000,
        tutorShare: 880000,
      });

      const start = new Date('2026-01-15T10:00:00Z');
      const end = new Date('2026-01-15T12:00:00Z');

      const result = await service.createBooking(
        'learner_1',
        'ad_1',
        start,
        end,
      );

      expect(result.priceTotal).toBe(1000000);
      expect(result.commission).toBe(120000);
      expect(result.tutorShare).toBe(880000);
      expect(mockPrismaService.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            commissionPolicySnapshot: expect.objectContaining({
              rateBps: 1200,
            }),
            learnerSnapshot: {
              id: 'learner_1',
              name: 'Learner',
              username: 'learner',
            },
            tutorSnapshot: {
              id: 'tutor_1',
              name: 'Tutor',
              username: 'tutor',
            },
          }),
        }),
      );
    });

    it('should throw BadRequestException when ad is not found or inactive', async () => {
      mockAdService.findById.mockResolvedValue(null);

      await expect(
        service.createBooking(
          'learner_1',
          'nonexistent',
          new Date('2026-01-15T10:00:00Z'),
          new Date('2026-01-15T12:00:00Z'),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject ads that are not published', async () => {
      mockAdService.findById.mockResolvedValue({ ...ad, status: 'paused' });

      await expect(
        service.createBooking(
          'learner_1',
          'ad_1',
          new Date('2026-01-15T10:00:00Z'),
          new Date('2026-01-15T12:00:00Z'),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts ISO date strings from the HTTP layer', async () => {
      mockAdService.findById.mockResolvedValue(ad);
      mockPrismaService.booking.findFirst.mockResolvedValue(null);
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'learner_1',
        name: 'Learner',
        username: 'learner',
      });
      mockPrismaService.booking.create.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => data,
      );

      await service.createBooking(
        'learner_1',
        'ad_1',
        '2026-01-15T10:00:00.000Z',
        '2026-01-15T12:00:00.000Z',
      );

      expect(mockPrismaService.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            startTime: new Date('2026-01-15T10:00:00.000Z'),
            endTime: new Date('2026-01-15T12:00:00.000Z'),
          }),
        }),
      );
    });

    it('rejects an end time that is not after the start time', async () => {
      await expect(
        service.createBooking(
          'learner_1',
          'ad_1',
          new Date('2026-01-15T12:00:00Z'),
          new Date('2026-01-15T10:00:00Z'),
        ),
      ).rejects.toThrow('End time must be after start time');
      expect(mockAdService.findById).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when user already has booking for this ad', async () => {
      mockAdService.findById.mockResolvedValue(ad);
      mockPrismaService.booking.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createBooking(
          'learner_1',
          'ad_1',
          new Date('2026-01-15T10:00:00Z'),
          new Date('2026-01-15T12:00:00Z'),
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
