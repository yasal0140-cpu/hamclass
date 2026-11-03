import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeUniversityName } from '../university/university-normalization';
import { containsProhibitedPublicText } from 'shared';

@Injectable()
export default class AdService {
  constructor(private prisma: PrismaService) {}

  async findById(adId: string) {
    const ad = await this.prisma.ad.findUnique({
      where: { id: adId },
      include: {
        user: { select: { id: true, name: true, username: true } },
      },
    });
    if (!ad || ad.deletedAt) {
      throw new NotFoundException('Ad not found');
    }
    return ad;
  }

  async findAll(university?: string, courseTitle?: string) {
    const universitySearch = university?.trim();
    const normalizedUniversity = universitySearch
      ? normalizeUniversityName(universitySearch)
      : undefined;
    const courseSearch = courseTitle?.trim();

    return this.prisma.ad.findMany({
      where: {
        status: 'active',
        deletedAt: null,
        ...(courseSearch
          ? {
              courseTitle: {
                contains: courseSearch,
                mode: 'insensitive',
              },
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
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(data: {
    userId: string;
    universityId: string;
    courseTitle: string;
    pricePerHour: number;
    deliveryMode: string;
  }) {
    if (containsProhibitedPublicText(data.courseTitle)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    const university = await this.prisma.university.findUnique({
      where: { id: data.universityId },
      select: { id: true, isActive: true },
    });
    if (!university || !university.isActive) {
      throw new BadRequestException('An approved university is required');
    }

    return this.prisma.ad.create({
      data: {
        userId: data.userId,
        universityId: university.id,
        courseTitle: data.courseTitle,
        pricePerHour: data.pricePerHour,
        deliveryMode: data.deliveryMode,
        status: 'active',
      },
    });
  }

  async update(
    adId: string,
    data: {
      courseTitle?: string;
      pricePerHour?: number;
      deliveryMode?: string;
      status?: string;
    },
    userId: string,
  ) {
    if (data.courseTitle && containsProhibitedPublicText(data.courseTitle)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only update your own ads');
    }
    return this.prisma.ad.update({
      where: { id: adId },
      data,
    });
  }

  async delete(adId: string, userId: string) {
    const ad = await this.findById(adId);
    if (ad.userId !== userId) {
      throw new ForbiddenException('You can only delete your own ads');
    }
    return this.prisma.ad.update({
      where: { id: adId },
      data: { deletedAt: new Date(), status: 'archived' },
    });
  }
}
