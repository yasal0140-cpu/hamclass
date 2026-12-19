import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { normalizeUniversityName } from '../university/university-normalization';
import { containsProhibitedPublicText } from 'shared';
import {
  validateTransition,
  type AdAction,
  type AdStatus,
} from './ad-state-machine';
import NotificationService from '../notification/notification.service';
import { AnalyticsService } from '../analytics/analytics.service';

const COMMISSION_PERCENT = 12;

@Injectable()
export default class AdService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationService,
    @Optional() private settings?: SettingsService,
    @Optional() private analytics?: AnalyticsService,
  ) {}

  private async pricingPolicy() {
    const min =
      (await this.settings?.getNumber('price_min', 1000)) ?? 1000;
    const max =
      (await this.settings?.getNumber('price_max', 10_000_000)) ??
      10_000_000;
    const commission =
      (await this.settings?.getNumber('commission_rate', COMMISSION_PERCENT)) ??
      COMMISSION_PERCENT;
    return {
      min,
      max,
      commission:
        Number.isInteger(commission) && commission >= 0 && commission <= 100
          ? commission
          : COMMISSION_PERCENT,
    };
  }

  async findById(adId: string, trackView = false) {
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
          select: { id: true, rating: true, comment: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!ad || ad.status === 'deleted') {
      throw new NotFoundException('Ad not found');
    }
    const rating =
      ad.reviews && ad.reviews.length > 0
        ? ad.reviews.reduce((sum, r) => sum + r.rating, 0) / ad.reviews.length
        : 0;
    const { universityRel, ...adFields } = ad;
    if (trackView) {
      await this.analytics?.track('ad_viewed');
    }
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

  async findAll(
    params: {
      university?: string;
      courseTitle?: string;
      topics?: string;
      deliveryMode?: string;
      minPrice?: number;
      maxPrice?: number;
      minRating?: number;
      sort?: 'newest' | 'cheapest' | 'highest-rated';
      page?: number;
      limit?: number;
    } = {},
  ) {
    const {
      university,
      courseTitle,
      topics,
      deliveryMode,
      minPrice,
      maxPrice,
      minRating,
      sort = 'newest',
      page = 1,
      limit = 12,
    } = params;

    const universitySearch = university?.trim();
    // A UUID means the client submitted a university selected by id
    // (select-only picker); free text still goes through name/alias matching.
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const universityIdFilter =
      universitySearch && isUuid.test(universitySearch)
        ? universitySearch
        : undefined;
    const normalizedUniversity =
      universitySearch && !universityIdFilter
        ? normalizeUniversityName(universitySearch)
        : undefined;
    const courseSearch = courseTitle?.trim();
    const normalizedCourseSearch = courseSearch
      ? normalizeUniversityName(courseSearch)
      : undefined;
    const topicsSearch = topics?.trim();
    const normalizedTopicsSearch = topicsSearch
      ? normalizeUniversityName(topicsSearch)
      : undefined;

    const where: any = {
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
      ...(topicsSearch
        ? {
            OR: [
              {
                topics: {
                  contains: topicsSearch,
                  mode: 'insensitive',
                },
              },
              {
                topics: {
                  contains: normalizedTopicsSearch,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
      ...(universityIdFilter
        ? {
            universityRel: {
              is: { id: universityIdFilter, isActive: true },
            },
          }
        : {}),
      ...(universitySearch && !universityIdFilter && normalizedUniversity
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
      ...(deliveryMode ? { deliveryMode } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? {
            pricePerHour: {
              ...(minPrice !== undefined ? { gte: minPrice } : {}),
              ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
            },
          }
        : {}),
    };

    let orderBy: any = { createdAt: 'desc' };
    switch (sort) {
      case 'cheapest':
        orderBy = { pricePerHour: 'asc' };
        break;
      case 'highest-rated':
        orderBy = { reviews: { _count: 'desc' } };
        break;
      case 'newest':
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    const skip = (page - 1) * limit;
    const take = Math.min(limit, 50);

    const [ads, total] = await Promise.all([
      this.prisma.ad.findMany({
        where,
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
        orderBy,
        skip,
        take,
      }),
      this.prisma.ad.count({ where }),
    ]);

    const adsWithRating = ads.map((ad) => {
      const rating =
        ad.reviews && ad.reviews.length > 0
          ? ad.reviews.reduce((sum, r) => sum + r.rating, 0) / ad.reviews.length
          : 0;
      const { reviews, universityRel, ...adFields } = ad;
      return {
        ...adFields,
        university: universityRel,
        user: {
          ...ad.user,
          rating: Math.round(rating * 10) / 10,
          reviewCount: ad.reviews ? ad.reviews.length : 0,
        },
      };
    });

    let filteredAds = adsWithRating;
    if (minRating !== undefined) {
      filteredAds = adsWithRating.filter((ad) => ad.user.rating >= minRating);
    }

    const hasFilters = Boolean(
      universitySearch ||
        courseSearch ||
        topicsSearch ||
        deliveryMode ||
        minPrice !== undefined ||
        maxPrice !== undefined ||
        minRating !== undefined,
    );
    if (hasFilters) {
      const queryText = `${courseSearch ?? ''} ${topicsSearch ?? ''}`.trim();
      const queryLength =
        queryText.length <= 3 ? '1-3' : queryText.length <= 10 ? '4-10' : '11+';
      const resultCount =
        filteredAds.length === 0
          ? '0'
          : filteredAds.length <= 5
            ? '1-5'
            : filteredAds.length <= 20
              ? '6-20'
              : '21+';
      if (page === 1) {
        await this.analytics?.track('search_submitted', {
          dimensions: {
            ...(queryText ? { queryLength } : {}),
          },
        });
      }
      await this.analytics?.track('search_results_viewed', {
        dimensions: { resultCount },
      });
    }

    return {
      data: filteredAds,
      total: filteredAds.length,
      page,
      limit: take,
      totalPages: Math.ceil(filteredAds.length / take) || 1,
    };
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

    const pricing = await this.pricingPolicy();
    if (data.pricePerHour < pricing.min || data.pricePerHour > pricing.max) {
      throw new BadRequestException(
        `Hourly price must be between ${pricing.min} and ${pricing.max} IRR`,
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
        commissionSnapshot: pricing.commission,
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
    const published = await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'published' },
    });
    await this.analytics?.track('ad_published', {
      eventKey: `ad-published:${adId}`,
      dimensions: { deliveryMode: ad.deliveryMode as 'online' | 'in_person' | 'both' },
    });
    return published;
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
    console.log(`[mail-catcher] Ad restored: ad ${adId} for user ${ad.userId}`);
    return updated;
  }

  async update(
    adId: string,
    data: {
      courseTitle?: string;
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
    }

    if (data.pricePerHour !== undefined) {
      const pricing = await this.pricingPolicy();
      if (
        !Number.isInteger(data.pricePerHour) ||
        data.pricePerHour < pricing.min ||
        data.pricePerHour > pricing.max
      ) {
        throw new BadRequestException(
          `Hourly price must be between ${pricing.min} and ${pricing.max} IRR`,
        );
      }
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
        normalizedCourseTitle: data.courseTitle
          ? normalizeUniversityName(data.courseTitle)
          : undefined,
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
