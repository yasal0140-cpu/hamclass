import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { transitionResourceOrder } from './resource-order.machine';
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

  async findAllPublic(params: {
    course?: string;
    universityId?: string;
    minPrice?: number;
    maxPrice?: number;
    type?: string;
    condition?: string;
    availability?: 'in_stock' | 'all';
    sort?: 'newest' | 'cheapest' | 'price-desc';
    page?: number;
    limit?: number;
  } = {}) {
    const {
      course,
      universityId,
      minPrice,
      maxPrice,
      type,
      condition,
      availability = 'in_stock',
      sort = 'newest',
      page = 1,
      limit = 12,
    } = params;

    const where: any = {
      deletedAt: null,
      status: 'published',
      ...(course
        ? { course: { contains: course, mode: 'insensitive' } }
        : {}),
      ...(universityId
        ? { seller: { universityId } }
        : {}),
      ...(type ? { type } : {}),
      ...(condition ? { condition } : {}),
      ...(availability === 'in_stock' ? { stock: { gt: 0 } } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? {
            price: {
              ...(minPrice !== undefined ? { gte: minPrice } : {}),
              ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
            },
          }
        : {}),
    };

    let orderBy: any = { createdAt: 'desc' };
    switch (sort) {
      case 'cheapest':
        orderBy = { price: 'asc' };
        break;
      case 'price-desc':
        orderBy = { price: 'desc' };
        break;
      case 'newest':
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    const skip = (page - 1) * limit;
    const take = Math.min(limit, 50);

    const [resources, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        include: {
          seller: { select: { id: true, name: true, university: true } },
        },
        orderBy,
        skip,
        take,
      }),
      this.prisma.resource.count({ where }),
    ]);

    return {
      data: resources,
      total,
      page,
      limit: take,
      totalPages: Math.ceil(total / take) || 1,
    };
  }

  async findAll() {
    return this.prisma.resource.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createOrder(
    buyerId: string,
    resourceId: string,
    idempotencyKey: string,
  ) {
    if (!idempotencyKey.trim()) {
      throw new BadRequestException('An idempotency key is required');
    }

    return this.prisma.$transaction(
      async (transaction) => {
        const existing = await transaction.resourceOrder.findUnique({
          where: { idempotencyKey },
        });
        if (existing) {
          if (
            existing.buyerId !== buyerId ||
            existing.resourceId !== resourceId
          ) {
            throw new BadRequestException(
              'Order idempotency key was reused with different details',
            );
          }
          return existing;
        }
        const transition = transitionResourceOrder('new', 'create', 'buyer');

        const reserved = await transaction.resource.updateMany({
          where: { id: resourceId, deletedAt: null, stock: { gt: 0 } },
          data: { stock: { decrement: 1 } },
        });
        if (reserved.count !== 1) {
          throw new BadRequestException('Resource is out of stock');
        }

        const resource = await transaction.resource.findUnique({
          where: { id: resourceId },
          include: {
            seller: { select: { id: true, name: true, username: true } },
          },
        });
        const buyer = await transaction.user.findUnique({
          where: { id: buyerId },
          select: { id: true, name: true, username: true },
        });
        if (!resource || !buyer) {
          throw new BadRequestException('Resource or buyer not found');
        }

        return transaction.resourceOrder.create({
          data: {
            buyerId,
            resourceId,
            status: transition.state,
            price: resource.price,
            idempotencyKey,
            createdById: buyerId,
            priceSnapshot: { currency: 'IRR', amount: resource.price },
            commissionPolicySnapshot: {
              version: 'resource-v1',
              rateBps: 0,
              currency: 'IRR',
            },
            buyerSnapshot: buyer,
            sellerSnapshot: resource.seller,
            resourceSnapshot: {
              id: resource.id,
              title: resource.title,
              course: resource.course,
              type: resource.type,
            },
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async update(
    resourceId: string,
    actorId: string,
    data: {
      title?: string;
      course?: string;
      type?: 'book' | 'notes' | 'summary';
      condition?: 'new' | 'good' | 'fair';
      price?: number;
      stock?: number;
      description?: string;
      isDigital?: boolean;
    },
  ) {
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

    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { sellerId: true, deletedAt: true },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== actorId) {
      throw new ForbiddenException('Only the seller can update this resource');
    }
    return this.prisma.resource.update({
      where: { id: resourceId, sellerId: actorId },
      data,
    });
  }

  async delete(resourceId: string, actorId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { sellerId: true, deletedAt: true },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== actorId) {
      throw new ForbiddenException('Only the seller can delete this resource');
    }
    return this.prisma.resource.update({
      where: { id: resourceId, sellerId: actorId },
      data: { deletedAt: new Date(), status: 'archived' },
    });
  }
}
