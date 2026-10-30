import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export default class AdService {
  constructor(private prisma: PrismaService) {}

  async findById(adId: string) {
    const ad = await this.prisma.ad.findUnique({
      where: { id: adId },
    });
    if (!ad) {
      throw new NotFoundException('Ad not found');
    }
    return ad;
  }

  async findAll() {
    return this.prisma.ad.findMany({
      where: { status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByUser(userId: string) {
    return this.prisma.ad.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(data: {
    userId: string;
    university: string;
    courseTitle: string;
    pricePerHour: number;
    deliveryMode: string;
  }) {
    const ad = await this.prisma.ad.create({
      data: {
        userId: data.userId,
        university: data.university,
        courseTitle: data.courseTitle,
        pricePerHour: data.pricePerHour,
        deliveryMode: data.deliveryMode,
        status: 'active',
      },
    });

    return ad;
  }

  async update(adId: string, data: {
    courseTitle?: string;
    pricePerHour?: number;
    deliveryMode?: string;
    status?: string;
  }, userId: string) {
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
    return this.prisma.ad.delete({
      where: { id: adId },
    });
  }
}