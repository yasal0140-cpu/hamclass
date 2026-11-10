import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeUniversityName } from '../university/university-normalization';
import { containsProhibitedPublicText } from 'shared';
import {
  validateTransition,
  type AdAction,
  type AdStatus,
} from './ad-state-machine';
import NotificationService from '../notification/notification.service';

const COMMISSION_PERCENT = 12;

@Injectable()
export default class AdService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationService,
  ) {}

  async findById(adId: string) {
    const ad = await this.prisma.ad.findUnique({
      where: { id: adId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            biography: true,
          },
        },
        universityRel: {
          select: { name: true },
        },
        reviews: {
          where: { status: 'visible', deletedAt: null },
          select: { id: true, rating: true, comment: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!ad || ad.status === 'deleted') {
      throw new NotFoundException('Ad not found');
    }
    const rating =
      ad.reviews && ad.reviews.length > 0
        ? ad.reviews.reduce((sum, r) => sum + r.rating, 0) /
          ad.reviews.length
        : 0;
    const { universityRel, ...adFields } = ad;
    return {
      ...adFields,
      university: universityRel,
      user: {
        ...ad.user,
        rating: Math.round(rating * 10) / 10,
        reviewCount: ad.reviews ? ad.reviews.length : 0,
      },
    };
  }

  async findAll(university?: string, courseTitle?: string) {
    const universitySearch = university?.trim();
    const normalizedUniversity = universitySearch
      ? normalizeUniversityName(universitySearch)
      : undefined;
    const courseSearch = courseTitle?.trim();
    const normalizedCourseSearch = courseSearch
      ? normalizeUniversityName(courseSearch)
      : undefined;

    return this.prisma.ad.findMany({
      where: {
        status: 'published',
        ...(courseSearch
          ? {
              OR: [
                {
                  courseTitle: {
                    contains: courseSearch,
                    mode: 'insensitive',
                  },
                },
                {
                  normalizedCourseTitle: {
                    contains: normalizedCourseSearch,
                    mode: 'insensitive',
                  },
                },
              ],
            }
          : {}),
        ...(universitySearch && normalizedUniversity
          ? {
              universityRel: {
                is: {
                  OR: [
                    {
                      name: {
                        contains: universitySearch,
                        mode: 'insensitive',
                      },
                    },
                    {
                      aliases: {
                        some: {
                          normalizedName: {
                            contains: normalizedUniversity,
                          },
                        },
                      },
                    },
                  ],
                },
              },
            }
          : {}),
      },
      include: {
        user: { select: { id: true, name: true, university: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByUser(userId: string) {
    return this.prisma.ad.findMany({
      where: { userId, status: { not: 'deleted' } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(data: {
    userId: string;
    universityId: string;
    courseTitle: string;
    pricePerHour: number;
    deliveryMode: string;
    description?: string;
    topics?: string;
    city?: string;
    availabilityText?: string;
    level?: string;
  }) {
    if (containsProhibitedPublicText(data.courseTitle)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    for (const field of [
      data.description,
      data.topics,
      data.city,
      data.availabilityText,
      data.level,
    ]) {
      if (field && containsProhibitedPublicText(field)) {
        throw new BadRequestException(
          'Contact details and off-platform payment prompts are not allowed',
        );
      }
    }

    const university = await this.prisma.university.findUnique({
      where: { id: data.universityId },
      select: { id: true, isActive: true },
    });
    if (!university || !university.isActive) {
      throw new BadRequestException('An approved university is required');
    }

    if (
      (data.deliveryMode === 'in_person' || data.deliveryMode === 'both') &&
      (!data.city || !data.city.trim())
    ) {
      throw new BadRequestException(
        'City is required for in-person or both delivery modes',
      );
    }

    if (data.pricePerHour < 1000 || data.pricePerHour > 10000000) {
      throw new BadRequestException(
        'Hourly price must be between 100 and 1,000,000 toman',
      );
    }

    const normalizedCourseTitle = normalizeUniversityName(data.courseTitle);

    return this.prisma.ad.create({
      data: {
        userId: data.userId,
        universityId: university.id,
        courseTitle: data.courseTitle,
        normalizedCourseTitle,
        description: data.description || null,
        topics: data.topics || null,
        city: data.city || null,
        availabilityText: data.availabilityText || null,
        level: data.level || null,
        pricePerHour: data.pricePerHour,
        commissionSnapshot: COMMISSION_PERCENT,
        deliveryMode: data.deliveryMode,
        status: 'draft',
      },
    });
  }

  async publish(adId: string, userId: string) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only publish your own ads');
    }
    validateTransition(ad.status as AdStatus, 'publish', ['user']);
    return this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'published' },
    });
  }

  async pause(adId: string, userId: string) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only pause your own ads');
    }
    validateTransition(ad.status as AdStatus, 'pause', ['user']);
    return this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'paused' },
    });
  }

  async resume(adId: string, userId: string) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only resume your own ads');
    }
    validateTransition(ad.status as AdStatus, 'resume', ['user']);
    return this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'published' },
    });
  }

  async hide(adId: string, actorId: string, actorRoles: string[]) {
    const ad = await this.findById(adId);
    validateTransition(ad.status as AdStatus, 'hide', actorRoles);
    const updated = await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'hidden' },
    });
    await this.notifications.create(
      ad.userId,
      'ad_visibility',
      'آگهی شما مخفی شد',
      `آگهی "${ad.courseTitle}" توسط مدیریت مخفی شد.`,
    );
    console.log(
      `[mail-catcher] Ad visibility change: ad ${adId} hidden for user ${ad.userId}`,
    );
    return updated;
  }

  async reject(
    adId: string,
    actorId: string,
    actorRoles: string[],
    reason: string,
  ) {
    const ad = await this.findById(adId);
    validateTransition(ad.status as AdStatus, 'reject', actorRoles);
    if (!reason || !reason.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }
    const updated = await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'rejected', moderationReason: reason.trim() },
    });
    await this.notifications.create(
      ad.userId,
      'ad_visibility',
      'آگهی شما رد شد',
      `آگهی "${ad.courseTitle}" رد شد. دلیل: ${reason.trim()}`,
    );
    console.log(
      `[mail-catcher] Ad rejected: ad ${adId} for user ${ad.userId}, reason: ${reason.trim()}`,
    );
    return updated;
  }

  async restore(adId: string, actorId: string, actorRoles: string[]) {
    const ad = await this.findById(adId);
    validateTransition(ad.status as AdStatus, 'restore', actorRoles);
    const updated = await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'published', moderationReason: null },
    });
    await this.notifications.create(
      ad.userId,
      'ad_visibility',
      'آگهی شما تایید شد',
      `آگهی "${ad.courseTitle}" دوباره منتشر شد و برای همه قابل‌مشاهده است.`,
    );
    console.log(
      `[mail-catcher] Ad restored: ad ${adId} for user ${ad.userId}`,
    );
    return updated;
  }

  async update(
    adId: string,
    data: {
      courseTitle?: string;
      normalizedCourseTitle?: string;
      pricePerHour?: number;
      deliveryMode?: string;
      description?: string;
      topics?: string;
      city?: string;
      availabilityText?: string;
      level?: string;
    },
    userId: string,
  ) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only update your own ads');
    }

    if (data.courseTitle) {
      if (containsProhibitedPublicText(data.courseTitle)) {
        throw new BadRequestException(
          'Contact details and off-platform payment prompts are not allowed',
        );
      }
      data.normalizedCourseTitle = normalizeUniversityName(data.courseTitle);
    }

    if (
      (data.deliveryMode === 'in_person' || data.deliveryMode === 'both') &&
      (!data.city || !data.city.trim())
    ) {
      throw new BadRequestException(
        'City is required for in-person or both delivery modes',
      );
    }

    return this.prisma.ad.update({
      where: { id: adId },
      data: {
        courseTitle: data.courseTitle,
        normalizedCourseTitle: data.normalizedCourseTitle,
        description: data.description,
        topics: data.topics,
        city: data.city,
        availabilityText: data.availabilityText,
        level: data.level,
        pricePerHour: data.pricePerHour,
        deliveryMode: data.deliveryMode,
      },
    });
  }

  async softDelete(adId: string, userId: string) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only delete your own ads');
    }
    return this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'deleted', deletedAt: new Date() },
    });
  }

  async incrementViewCount(adId: string) {
    await this.prisma.ad.update({
      where: { id: adId },
      data: { viewCount: { increment: 1 } },
    });
  }
}
