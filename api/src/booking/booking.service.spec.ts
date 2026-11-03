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
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
};

const mockAdService = {
  findById: jest.fn(),
};

describe('BookingService', () => {
  let service: BookingService;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new BookingService(
      mockPrismaService as any,
      mockAdService as any,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createBooking', () => {
    const ad = {
      id: 'ad_1',
      userId: 'tutor_1',
      status: 'active',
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
          new Date(),
          new Date(),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when user already has booking for this ad', async () => {
      mockAdService.findById.mockResolvedValue(ad);
      mockPrismaService.booking.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createBooking('learner_1', 'ad_1', new Date(), new Date()),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
