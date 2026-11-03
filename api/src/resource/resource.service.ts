import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import { containsProhibitedPublicText } from 'shared';

@Injectable()
export default class ResourceService {
  constructor(private prisma: PrismaService) {}

  async createSeller(data: {
    sellerId: string;
    title: string;
    course: string;
    type: 'book' | 'notes' | 'summary';
    condition: 'new' | 'good' | 'fair';
    price: number;
    isDigital?: boolean;
    description?: string;
  }) {
    if (
      [data.title, data.course, data.description].some(
        (value) => value && containsProhibitedPublicText(value),
      )
    ) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    const resource = await this.prisma.resource.create({
      data: {
        id: uuidv4(),
        sellerId: data.sellerId,
        title: data.title,
        course: data.course,
        type: data.type,
        condition: data.condition,
        price: data.price,
        stock: 1,
        isDigital: data.isDigital ?? true, // Phase 1: digital only
        description: data.description,
      },
    });

    return resource;
  }

  async findById(resourceId: string) {
    return this.prisma.resource.findUnique({
      where: { id: resourceId, deletedAt: null },
    });
  }

  async findByCourse(course: string) {
    return this.prisma.resource.findMany({
      where: { course, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findAll() {
    return this.prisma.resource.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(resourceId: string, data: any) {
    if (
      [data.title, data.course, data.description].some(
        (value) =>
          typeof value === 'string' && containsProhibitedPublicText(value),
      )
    ) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    return this.prisma.resource.update({
      where: { id: resourceId },
      data,
    });
  }

  async delete(resourceId: string) {
    return this.prisma.resource.update({
      where: { id: resourceId },
      data: { deletedAt: new Date(), status: 'archived' },
    });
  }
}
