import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { containsProhibitedPublicText } from 'shared';
import { AnalyticsService } from '../analytics/analytics.service';

@Injectable()
export default class ProfileService {
  constructor(
    private prisma: PrismaService,
    @Optional() private analytics?: AnalyticsService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        name: true,
        username: true,
        university: true,
        universityId: true,
        universityRel: { select: { name: true } },
        major: true,
        biography: true,
        photo: true,
        createdAt: true,
        ads: {
          where: { status: 'published' },
          select: {
            id: true,
            courseTitle: true,
            pricePerHour: true,
            deliveryMode: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        tutorReviews: {
          where: { status: 'visible', deletedAt: null },
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.status === 'deleted' || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    // Compute aggregate rating from visible reviews
    const reviews = user.tutorReviews;
    const averageRating =
      reviews.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : 0;

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      avatarUrl: user.photo
        ? `/api/v1/avatar/${encodeURIComponent(user.photo)}`
        : null,
      university: user.universityRel?.name ?? user.university,
      universityId: user.universityId,
      major: user.major,
      biography: user.biography,
      createdAt: user.createdAt,
      activeAds: user.ads,
      reviews: user.tutorReviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
      averageRating: Math.round(averageRating * 10) / 10,
      reviewCount: reviews.length,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (
      [dto.name, dto.major, dto.biography].some(
        (value) => value && containsProhibitedPublicText(value),
      )
    ) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    const wasComplete = Boolean(
      user.name && user.universityId && user.biography,
    );

    // Check username uniqueness if changing
    const username = dto.username?.trim().toLocaleLowerCase('en-US');
    const currentUsername = user.username.trim().toLocaleLowerCase('en-US');
    if (username && username !== currentUsername) {
      const existing = await this.prisma.user.findUnique({
        where: { username },
      });
      if (existing) {
        throw new BadRequestException('Username already taken');
      }
    }

    let universityName: string | null | undefined;
    if (dto.universityId) {
      const university = await this.prisma.university.findUnique({
        where: { id: dto.universityId },
        select: { id: true, name: true, isActive: true },
      });
      if (!university) {
        throw new BadRequestException('University not found');
      }
      if (!university.isActive) {
        throw new BadRequestException('University is not active');
      }
      universityName = university.name;
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(username ? { username } : {}),
        ...(dto.universityId !== undefined
          ? {
              universityId: dto.universityId,
              university: universityName ?? null,
            }
          : {}),
        ...(dto.major !== undefined ? { major: dto.major.trim() } : {}),
        ...(dto.biography !== undefined
          ? { biography: dto.biography.trim() }
          : {}),
      },
      select: {
        id: true,
        name: true,
        username: true,
        university: true,
        universityId: true,
        major: true,
        biography: true,
        updatedAt: true,
      },
    });

    if (
      !wasComplete &&
      updated.name &&
      updated.universityId &&
      updated.biography
    ) {
      await this.analytics?.track('profile_completed', {
        eventKey: `profile-completed:${updated.id}`,
      });
    }

    return updated;
  }
}
