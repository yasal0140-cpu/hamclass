import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import AdService from './ad.service';
import { PrismaService } from '../prisma/prisma.service';
import NotificationService from '../notification/notification.service';

const mockPrismaService = {
  university: {
    findUnique: jest.fn(),
  },
  ad: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
};

const mockNotificationService = {
  create: jest.fn(),
};

describe('AdService', () => {
  let service: AdService;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AdService(
      mockPrismaService as any,
      mockNotificationService as any,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findById', () => {
    it('should return an ad with its university relation when found', async () => {
      const ad = {
        id: 'ad_1',
        userId: 'user_1',
        universityRel: { name: 'University of Tehran' },
        user: {
          id: 'user_1',
          name: null,
          username: 'testuser',
          biography: null,
        },
        reviews: [],
      };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      const result = await service.findById('ad_1');
      expect(result).toEqual({
        id: 'ad_1',
        userId: 'user_1',
        university: { name: 'University of Tehran' },
        reviews: [],
        user: {
          id: 'user_1',
          name: null,
          username: 'testuser',
          biography: null,
          rating: 0,
          reviewCount: 0,
        },
      });
      expect(mockPrismaService.ad.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            universityRel: { select: { name: true } },
          }),
        }),
      );
    });

    it('should throw NotFoundException when ad not found', async () => {
      mockPrismaService.ad.findUnique.mockResolvedValue(null);

      await expect(service.findById('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException when ad is deleted', async () => {
      mockPrismaService.ad.findUnique.mockResolvedValue({
        id: 'ad_1',
        status: 'deleted',
      });

      await expect(service.findById('ad_1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('should return published ads with pagination', async () => {
      const ads = [
        {
          id: 'ad_1',
          status: 'published',
          userId: 'user_1',
          universityRel: null,
          user: { id: 'user_1', name: null, university: null },
          reviews: [],
        },
      ];
      mockPrismaService.ad.findMany.mockResolvedValue(ads);
      mockPrismaService.ad.count.mockResolvedValue(ads.length);

      const result = await service.findAll();
      expect(result).toEqual({
        data: [
          {
            id: 'ad_1',
            status: 'published',
            userId: 'user_1',
            university: null,
            user: {
              id: 'user_1',
              name: null,
              university: null,
              rating: 0,
              reviewCount: 0,
            },
          },
        ],
        total: ads.length,
        page: 1,
        limit: 12,
        totalPages: 1,
      });
      expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith({
        where: { status: 'published' },
        include: {
          user: { select: { id: true, name: true, university: true } },
          universityRel: {
            select: { name: true },
          },
          reviews: {
            where: { status: 'visible', deletedAt: null },
            select: { rating: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 12,
      });
    });

    it('normalizes the course title independently of the university filter', async () => {
      mockPrismaService.ad.findMany.mockResolvedValue([]);
      mockPrismaService.ad.count.mockResolvedValue(0);

      await service.findAll({ courseTitle: 'رياضي ۲' });

      expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'published',
            OR: [
              { courseTitle: { contains: 'رياضي ۲', mode: 'insensitive' } },
              {
                normalizedCourseTitle: {
                  contains: 'ریاضی 2',
                  mode: 'insensitive',
                },
              },
            ],
          }),
        }),
      );
    });
  });

  describe('findByUser', () => {
    it('should return non-deleted ads for a user', async () => {
      const ads = [{ id: 'ad_1', userId: 'user_1' }];
      mockPrismaService.ad.findMany.mockResolvedValue(ads);

      const result = await service.findByUser('user_1');
      expect(result).toEqual(ads);
      expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith({
        where: { userId: 'user_1', status: { not: 'deleted' } },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('create', () => {
    it('should create an ad with draft status and commission snapshot', async () => {
      const createData = {
        userId: 'user_1',
        universityId: 'uni_1',
        courseTitle: 'Calculus II',
        pricePerHour: 500000,
        deliveryMode: 'online',
      };
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: true,
      });
      const createdAd = { id: 'ad_1', ...createData, status: 'draft' };
      mockPrismaService.ad.create.mockResolvedValue(createdAd);

      const result = await service.create(createData);
      expect(result).toEqual(createdAd);
      expect(mockPrismaService.ad.create).toHaveBeenCalledWith({
        data: {
          userId: 'user_1',
          universityId: 'uni_1',
          courseTitle: 'Calculus II',
          normalizedCourseTitle: 'calculus ii',
          description: null,
          topics: null,
          city: null,
          availabilityText: null,
          level: null,
          pricePerHour: 500000,
          commissionSnapshot: 12,
          deliveryMode: 'online',
          status: 'draft',
        },
      });
    });

    it('rejects ads with a missing or inactive university', async () => {
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: false,
      });

      await expect(
        service.create({
          userId: 'user_1',
          universityId: 'uni_1',
          courseTitle: 'Calculus II',
          pricePerHour: 500000,
          deliveryMode: 'online',
        }),
      ).rejects.toThrow('An approved university is required');
      expect(mockPrismaService.ad.create).not.toHaveBeenCalled();
    });

    it('requires city for in-person delivery mode', async () => {
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: true,
      });

      await expect(
        service.create({
          userId: 'user_1',
          universityId: 'uni_1',
          courseTitle: 'Calculus II',
          pricePerHour: 500000,
          deliveryMode: 'in_person',
        }),
      ).rejects.toThrow('City is required');
    });

    it('rejects ads with prohibited contact text in description', async () => {
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: true,
      });

      await expect(
        service.create({
          userId: 'user_1',
          universityId: 'uni_1',
          courseTitle: 'Calculus II',
          pricePerHour: 500000,
          deliveryMode: 'online',
          description: 'Contact me on telegram @tutor',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects price below minimum', async () => {
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: true,
      });

      await expect(
        service.create({
          userId: 'user_1',
          universityId: 'uni_1',
          courseTitle: 'Calculus II',
          pricePerHour: 100,
          deliveryMode: 'online',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('publish', () => {
    it('publishes a draft ad owned by the user', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      const publishedAd = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(publishedAd);

      const result = await service.publish('ad_1', 'user_1');
      expect(result).toEqual(publishedAd);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'published' },
      });
    });

    it('throws when ad is not a draft', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.publish('ad_1', 'user_1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws ForbiddenException when user does not own the ad', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.publish('ad_1', 'user_2')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('pause', () => {
    it('pauses a published ad owned by the user', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      const pausedAd = { id: 'ad_1', userId: 'user_1', status: 'paused' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(pausedAd);

      const result = await service.pause('ad_1', 'user_1');
      expect(result).toEqual(pausedAd);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'paused' },
      });
    });

    it('throws when ad is not published', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.pause('ad_1', 'user_1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws ForbiddenException when user does not own the ad', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.pause('ad_1', 'user_2')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('resume', () => {
    it('resumes a paused ad owned by the user', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'paused' };
      const publishedAd = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(publishedAd);

      const result = await service.resume('ad_1', 'user_1');
      expect(result).toEqual(publishedAd);
    });

    it('throws when ad is not paused', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.resume('ad_1', 'user_1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('hide', () => {
    it('hides a published ad as moderator', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      const hiddenAd = { id: 'ad_1', userId: 'user_1', status: 'hidden' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(hiddenAd);

      const result = await service.hide('ad_1', 'admin-1', ['moderator']);
      expect(result).toEqual(hiddenAd);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'hidden' },
      });
    });

    it('hides a paused ad as moderator', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'paused' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(ad);

      await service.hide('ad_1', 'admin-1', ['moderator']);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'hidden' },
      });
    });

    it('rejects hiding from draft', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.hide('ad_1', 'admin-1', ['moderator']),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects non-moderator from hiding', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.hide('ad_1', 'user-2', ['user'])).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('reject', () => {
    it('rejects a published ad with reason', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      const rejectedAd = {
        id: 'ad_1',
        userId: 'user_1',
        status: 'rejected',
        moderationReason: 'Spam',
      };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(rejectedAd);

      const result = await service.reject(
        'ad_1',
        'admin-1',
        ['moderator'],
        'Spam',
      );
      expect(result).toEqual(rejectedAd);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'rejected', moderationReason: 'Spam' },
      });
    });

    it('requires a reason to reject', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.reject('ad_1', 'admin-1', ['moderator'], '  '),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects non-moderator from rejecting', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.reject('ad_1', 'user-2', ['user'], 'Spam'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('restore', () => {
    it('restores a hidden ad as moderator', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'hidden' };
      const publishedAd = { id: 'ad_1', userId: 'user_1', status: 'published' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(publishedAd);

      const result = await service.restore('ad_1', 'admin-1', ['moderator']);
      expect(result).toEqual(publishedAd);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'published', moderationReason: null },
      });
    });

    it('restores a rejected ad as moderator', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'rejected' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(ad);

      await service.restore('ad_1', 'admin-1', ['moderator']);
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'published', moderationReason: null },
      });
    });

    it('rejects restoring from draft', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'draft' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.restore('ad_1', 'admin-1', ['moderator']),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects non-moderator from restoring', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', status: 'hidden' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.restore('ad_1', 'user-2', ['user'])).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('update', () => {
    it('should update an ad owned by the user', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
      const updatedAd = {
        id: 'ad_1',
        userId: 'user_1',
        courseTitle: 'New Title',
      };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(updatedAd);

      const result = await service.update(
        'ad_1',
        { courseTitle: 'New Title' },
        'user_1',
      );
      expect(result).toEqual(updatedAd);
    });

    it('should throw ForbiddenException when user does not own the ad', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.update('ad_1', { courseTitle: 'New Title' }, 'user_2'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a price outside the commission policy', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(
        service.update('ad_1', { pricePerHour: 999 }, 'user_1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.update('ad_1', { pricePerHour: 10_000_001 }, 'user_1'),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.ad.update).not.toHaveBeenCalled();
    });

    it('derives the normalized title and ignores a client-injected value', async () => {
      const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(ad);

      await service.update(
        'ad_1',
        {
          courseTitle: 'New Title',
          normalizedCourseTitle: 'poisoned-search-key',
        } as never,
        'user_1',
      );

      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: expect.objectContaining({
          courseTitle: 'New Title',
          normalizedCourseTitle: 'new title',
        }),
      });
    });
  });

  describe('softDelete', () => {
    it('should soft-delete an ad owned by the user', async () => {
      const ad = { id: 'ad_1', userId: 'user_1' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);
      mockPrismaService.ad.update.mockResolvedValue(ad);

      await service.softDelete('ad_1', 'user_1');
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { status: 'deleted', deletedAt: expect.any(Date) },
      });
    });

    it('should throw ForbiddenException when user does not own the ad', async () => {
      const ad = { id: 'ad_1', userId: 'user_1' };
      mockPrismaService.ad.findUnique.mockResolvedValue(ad);

      await expect(service.softDelete('ad_1', 'user_2')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('incrementViewCount', () => {
    it('increments view count for an ad', async () => {
      mockPrismaService.ad.update.mockResolvedValue({});
      await service.incrementViewCount('ad_1');
      expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
        where: { id: 'ad_1' },
        data: { viewCount: { increment: 1 } },
      });
    });
  });
});
