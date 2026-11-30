import { createHash } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { OpsEventsService } from '../observability/ops-events.service';
import type { OperationalOutcome } from '../observability/ops-events.service';
import { ResourceFileService } from './resource-file.service';
import { transitionResourceOrder } from './resource-order.machine';
import {
  transitionResourceListing,
  ResourceListingActor,
} from './resource-listing.machine';
import {
  isTokenExpired,
  mintDownloadToken,
  verifyDownloadToken,
} from './download-token.service';
import { assertPermission, hasPermission } from '../auth/permissions';
import { v4 as uuidv4 } from 'uuid';
import { containsResourceProhibitedText } from 'shared';

export const RESOURCE_RIGHTS_POLICY_VERSION = 'resource-rights-v1';
const MIN_PRICE = 1000; // 100 toman
const MAX_PRICE = 10_000_000; // 1,000,000 toman
const DEFAULT_COMMISSION_PERCENT = 12;

export type ListingType = 'notes' | 'summary' | 'slides' | 'other';

const LISTING_TYPES: ListingType[] = ['notes', 'summary', 'slides', 'other'];

function listingActor(roles: readonly string[]): ResourceListingActor {
  if (hasPermission(roles, 'users:suspend')) {
    // moderators and super-admins share the suspension permission; super-admin
    // also has universities:manage, but either role acts as 'moderator' here.
    return 'moderator';
  }
  return 'owner';
}

function listingTransition(
  state: Parameters<typeof transitionResourceListing>[0],
  event: Parameters<typeof transitionResourceListing>[1],
  actor: ResourceListingActor,
) {
  try {
    return transitionResourceListing(state, event, actor);
  } catch (error) {
    throw new BadRequestException((error as Error).message);
  }
}

@Injectable()
export default class ResourceService {
  constructor(
    private prisma: PrismaService,
    private fileService: ResourceFileService,
    @Optional() private settings?: SettingsService,
    @Optional() private analytics?: AnalyticsService,
    @Optional() private ops?: OpsEventsService,
  ) {}

  /** Resource commission percent from the versioned platform setting. */
  private async resourceCommissionPercent(): Promise<number> {
    if (this.settings) {
      const parsed = await this.settings.getNumber(
        'commission_rate',
        DEFAULT_COMMISSION_PERCENT,
      );
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        return Math.round(parsed);
      }
    }
    const setting = await this.prisma.settings.findUnique({
      where: { key: 'commission_rate' },
    });
    const parsed = setting ? Number(setting.value) : DEFAULT_COMMISSION_PERCENT;
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return DEFAULT_COMMISSION_PERCENT;
    }
    return Math.round(parsed);
  }

  private async assertValidListingText(input: {
    title?: string;
    course?: string;
    description?: string;
  }) {
    for (const value of [input.title, input.course, input.description]) {
      if (typeof value === 'string' && containsResourceProhibitedText(value)) {
        throw new BadRequestException(
          'عنوان یا توضیحات منبع حاوی محتوای غیرمجاز است (contact details, pirated/scanned material, leaked exams, or personal data are not allowed)',
        );
      }
    }
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (title.length < 5 || title.length > 150) {
        throw new BadRequestException('Title must be between 5 and 150 characters');
      }
    }
    if (input.course !== undefined) {
      const course = input.course.trim();
      if (course.length < 2 || course.length > 120) {
        throw new BadRequestException('Course must be between 2 and 120 characters');
      }
    }
    if (input.description !== undefined && input.description.length > 3000) {
      throw new BadRequestException('Description must be at most 3000 characters');
    }
  }

  private assertValidPrice(price: number) {
    if (
      !Number.isSafeInteger(price) ||
      price < MIN_PRICE ||
      price > MAX_PRICE
    ) {
      throw new BadRequestException(
        `Price must be an integer between ${MIN_PRICE} and ${MAX_PRICE} IRR`,
      );
    }
  }

  /**
   * Creates a draft listing. Requires a rights attestation (stored with the
   * policy version, user id, and timestamp) and an optional approved active
   * university. Files are uploaded separately; publication requires at least
   * one scanned-clean file.
   */
  async createListing(
    sellerId: string,
    data: {
      title: string;
      course: string;
      type: ListingType;
      price: number;
      description?: string;
      universityId?: string;
      stock?: number;
      rightsAttested: boolean;
    },
  ) {
    if (!data.rightsAttested) {
      throw new BadRequestException(
        'حق نشر محتوا باید تأیید شود (the rights attestation checkbox is required)',
      );
    }
    await this.assertValidListingText(data);
    this.assertValidPrice(data.price);
    if (!LISTING_TYPES.includes(data.type)) {
      throw new BadRequestException('Unknown listing type');
    }
    let stock: number | null = null; // unlimited by default
    if (data.stock !== undefined && data.stock !== null) {
      if (!Number.isSafeInteger(data.stock) || data.stock < 0) {
        throw new BadRequestException('Stock must be a non-negative integer');
      }
      stock = data.stock;
    }

    let universityId: string | undefined;
    if (data.universityId) {
      const university = await this.prisma.university.findUnique({
        where: { id: data.universityId },
        select: { id: true, isActive: true },
      });
      if (!university || !university.isActive) {
        throw new BadRequestException('University must be an approved active university');
      }
      universityId = university.id;
    }

    const commission = await this.resourceCommissionPercent();
    const now = new Date();

    const [resource] = await this.prisma.$transaction([
      this.prisma.resource.create({
        data: {
          id: uuidv4(),
          sellerId,
          title: data.title.trim(),
          course: data.course.trim(),
          type: data.type,
          price: data.price,
          stock,
          description: data.description?.trim(),
          universityId,
          status: 'draft',
          commissionSnapshot: commission,
          rightsAttestedAt: now,
          rightsPolicyVersion: RESOURCE_RIGHTS_POLICY_VERSION,
        },
      }),
      this.prisma.consent.upsert({
        where: {
          userId_policy_version: {
            userId: sellerId,
            policy: 'resource-rights',
            version: RESOURCE_RIGHTS_POLICY_VERSION,
          },
        },
        update: {},
        create: {
          userId: sellerId,
          policy: 'resource-rights',
          version: RESOURCE_RIGHTS_POLICY_VERSION,
          acceptedAt: now,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          userId: sellerId,
          action: 'resource.listing.created',
          targetType: 'resource',
          details: `rightsPolicyVersion=${RESOURCE_RIGHTS_POLICY_VERSION}`,
        },
      }),
    ]);

    return resource;
  }

  async updateListing(
    resourceId: string,
    actorId: string,
    data: {
      title?: string;
      course?: string;
      type?: ListingType;
      price?: number;
      description?: string;
      universityId?: string | null;
      stock?: number | null;
    },
  ) {
    await this.assertValidListingText(data);
    if (data.price !== undefined) {
      this.assertValidPrice(data.price);
    }
    if (data.type !== undefined && !LISTING_TYPES.includes(data.type)) {
      throw new BadRequestException('Unknown listing type');
    }
    let stock = data.stock;
    if (stock !== undefined && stock !== null) {
      if (!Number.isSafeInteger(stock) || stock < 0) {
        throw new BadRequestException('Stock must be a non-negative integer');
      }
    }

    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: {
        sellerId: true,
        status: true,
        deletedAt: true,
        stock: true,
        universityId: true,
      },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== actorId) {
      throw new ForbiddenException('Only the seller can update this listing');
    }
    if (!['draft', 'published', 'rejected'].includes(resource.status)) {
      throw new BadRequestException('Listing cannot be edited in its current state');
    }

    let universityId: string | null | undefined;
    if (data.universityId !== undefined) {
      if (data.universityId === null) {
        universityId = null;
      } else {
        const university = await this.prisma.university.findUnique({
          where: { id: data.universityId },
          select: { id: true, isActive: true },
        });
        if (!university || !university.isActive) {
          throw new BadRequestException('University must be an approved active university');
        }
        universityId = university.id;
      }
    }

    const updated = await this.prisma.resource.update({
      where: { id: resourceId, sellerId: actorId },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.course !== undefined ? { course: data.course.trim() } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.description !== undefined
          ? { description: data.description.trim() }
          : {}),
        ...(universityId !== undefined ? { universityId } : {}),
        ...(stock !== undefined ? { stock } : {}),
      },
    });
    await this.fileService.refreshPreviewMeta(resourceId);
    return updated;
  }

  async publishListing(resourceId: string, actorId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        files: { where: { status: { not: 'rejected' } } },
      },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== actorId) {
      throw new ForbiddenException('Only the seller can publish this listing');
    }

    const transition = listingTransition(
      resource.status as Parameters<typeof transitionResourceListing>[0],
      'publish',
      'owner',
    );

    const cleanFiles = resource.files.filter((file) => file.status === 'clean');
    if (resource.files.length === 0 || cleanFiles.length === 0) {
      throw new BadRequestException(
        'At least one scanned-clean file is required before publication',
      );
    }
    if (cleanFiles.length !== resource.files.length) {
      throw new BadRequestException(
        'All files must be clean before publication',
      );
    }

    const updated = await this.prisma.resource.update({
      where: { id: resourceId },
      data: {
        status: transition.state,
        publishedAt: new Date(),
        moderationReason: null,
      },
    });
    await this.fileService.refreshPreviewMeta(resourceId);
    await this.analytics?.track('resource_listing_published', {
      eventKey: `resource-listing-published:${resourceId}`,
    });
    return updated;
  }

  async unpublishListing(resourceId: string, actorId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { sellerId: true, status: true, deletedAt: true },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== actorId) {
      throw new ForbiddenException('Only the seller can unpublish this listing');
    }
    listingTransition(
      resource.status as Parameters<typeof transitionResourceListing>[0],
      'unpublish',
      'owner',
    );
    return this.prisma.resource.update({
      where: { id: resourceId },
      data: { status: 'draft' },
    });
  }

  /** Soft delete only; order/finance history is preserved. */
  async deleteListing(resourceId: string, actorId: string, roles: readonly string[] = []) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { sellerId: true, status: true, deletedAt: true },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    const isOwner = resource.sellerId === actorId;
    if (!isOwner) {
      throw new ForbiddenException('Only the seller can delete this listing');
    }
    listingTransition(
      resource.status as Parameters<typeof transitionResourceListing>[0],
      'delete',
      isOwner ? 'owner' : listingActor(roles),
    );
    return this.prisma.resource.update({
      where: { id: resourceId, sellerId: actorId },
      data: { status: 'deleted', deletedAt: new Date() },
    });
  }

  /** Seller dashboard: own listings with status and file/order counts. */
  async getSellerListings(sellerId: string) {
    const listings = await this.prisma.resource.findMany({
      where: { sellerId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        files: { select: { id: true, status: true, fileName: true, sizeBytes: true } },
        _count: { select: { resourceOrders: true } },
      },
    });
    return listings.map((listing) => ({
      id: listing.id,
      title: listing.title,
      course: listing.course,
      type: listing.type,
      price: listing.price,
      stock: listing.stock,
      status: listing.status,
      moderationReason: listing.moderationReason,
      commissionSnapshot: listing.commissionSnapshot,
      createdAt: listing.createdAt,
      fileCount: listing.files.length,
      files: listing.files,
      orderCount: listing._count.resourceOrders,
    }));
  }

  /** Public browse/search: no login required, only published listings. */
  async searchListings(params: {
    q?: string;
    course?: string;
    universityId?: string;
    minPrice?: number;
    maxPrice?: number;
    type?: string;
    availability?: 'in_stock' | 'all';
    sort?: 'newest' | 'cheapest' | 'price-desc';
    page?: number;
    limit?: number;
  } = {}) {
    const {
      q,
      course,
      universityId,
      minPrice,
      maxPrice,
      type,
      availability = 'all',
      sort = 'newest',
      page = 1,
      limit = 12,
    } = params;

    const where: any = {
      status: 'published',
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { course: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(course
        ? { course: { contains: course, mode: 'insensitive' } }
        : {}),
      ...(universityId ? { universityId } : {}),
      ...(type ? { type } : {}),
      ...(availability === 'in_stock'
        ? { OR: [{ stock: { gt: 0 } }, { stock: null }] }
        : {}),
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
    if (sort === 'cheapest') orderBy = { price: 'asc' };
    if (sort === 'price-desc') orderBy = { price: 'desc' };

    const take = Math.min(Math.max(limit, 1), 50);
    const skip = (Math.max(page, 1) - 1) * take;

    const [listings, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        include: {
          seller: { select: { id: true, name: true, username: true } },
          universityRel: { select: { id: true, name: true } },
        },
        orderBy,
        skip,
        take,
      }),
      this.prisma.resource.count({ where }),
    ]);

    return {
      data: listings.map((listing) => this.toPublicListing(listing)),
      total,
      page,
      limit: take,
      totalPages: Math.ceil(total / take) || 1,
    };
  }

  /**
   * Public detail: published listings are visible to everyone; non-published
   * listings only to their owner or a moderator.
   */
  async getPublicListing(
    resourceId: string,
    viewer?: { id: string; roles: readonly string[] },
  ) {
    const listing = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        seller: { select: { id: true, name: true, username: true } },
        universityRel: { select: { id: true, name: true } },
      },
    });
    if (!listing || listing.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    const isOwner = viewer?.id === listing.sellerId;
    const isModerator = hasPermission(viewer?.roles ?? [], 'users:suspend');
    const publiclyVisible = ['published', 'sold_out'].includes(listing.status);
    if (!publiclyVisible && !isOwner && !isModerator) {
      throw new NotFoundException('Resource not found');
    }
    return this.toPublicListing(listing, isOwner || isModerator);
  }

  /** Safe public shape: preview metadata only, no commission or file keys. */
  private toPublicListing(
    listing: any,
    includeModerationFields = false,
  ) {
    const stock: number | null = listing.stock ?? null;
    const base = {
      id: listing.id,
      title: listing.title,
      course: listing.course,
      type: listing.type,
      price: listing.price,
      description: listing.description,
      status: listing.status,
      stock,
      previewMeta: listing.previewMeta ?? null,
      createdAt: listing.createdAt,
      seller: listing.seller,
      university: listing.universityRel,
    };
    if (!includeModerationFields) {
      return base;
    }
    return {
      ...base,
      moderationReason: listing.moderationReason,
      commissionSnapshot: listing.commissionSnapshot,
    };
  }

  // -------------------------------------------------------------------------
  // Checkout (phase 12 item 5): the order is created pending; stock is
  // decremented atomically at verified payment time.
  // -------------------------------------------------------------------------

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

        // Re-check the listing immediately before checkout.
        const resource = await transaction.resource.findUnique({
          where: { id: resourceId },
          include: {
            seller: { select: { id: true, name: true, username: true } },
          },
        });
        if (!resource || resource.deletedAt) {
          throw new NotFoundException('Resource not found');
        }
        if (resource.sellerId === buyerId) {
          throw new ForbiddenException('Buying your own listing is not allowed');
        }
        if (resource.status !== 'published') {
          throw new BadRequestException('Listing is not available for purchase');
        }
        if (resource.stock !== null && resource.stock <= 0) {
          throw new BadRequestException('Listing is sold out');
        }

        const buyer = await transaction.user.findUnique({
          where: { id: buyerId },
          select: { id: true, name: true, username: true },
        });
        if (!buyer) {
          throw new BadRequestException('Buyer not found');
        }

        const commission = Math.round(resource.price * (resource.commissionSnapshot / 100));
        const transition = transitionResourceOrder('new', 'create', 'buyer');

        return transaction.resourceOrder.create({
          data: {
            buyerId,
            resourceId,
            status: transition.state,
            price: resource.price,
            commission,
            sellerShare: resource.price - commission,
            idempotencyKey,
            createdById: buyerId,
            priceSnapshot: { currency: 'IRR', amount: resource.price },
            commissionPolicySnapshot: {
              version: 'resource-v1',
              ratePercent: resource.commissionSnapshot,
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
      { isolationLevel: 'Serializable' as const },
    );
  }

  // -------------------------------------------------------------------------
  // Downloads (phase 12 items 5-6): short-lived buyer-only signed links whose
  // validity is re-checked against the database at download time, so refunds,
  // takedowns, and revocations invalidate previously minted links.
  // -------------------------------------------------------------------------

  /** Buyer dashboard: every order with its entitlement and file list. */
  async getPurchases(buyerId: string) {
    const orders = await this.prisma.resourceOrder.findMany({
      where: { buyerId },
      orderBy: { createdAt: 'desc' },
      include: {
        resource: {
          select: {
            id: true,
            title: true,
            course: true,
            type: true,
            previewMeta: true,
            status: true,
          },
        },
        entitlements: {
          select: { id: true, status: true, revokedAt: true, revokedReason: true },
        },
      },
    });
    return orders.map((order) => ({
      id: order.id,
      status: order.status,
      price: order.price,
      paymentId: order.paymentId,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      resource: order.resource,
      entitlement: order.entitlements[0]
        ? {
            id: order.entitlements[0].id,
            status: order.entitlements[0].status,
            revokedAt: order.entitlements[0].revokedAt,
            revokedReason: order.entitlements[0].revokedReason,
          }
        : null,
    }));
  }

  /** Seller dashboard: orders for own listings plus an earnings summary. */
  async getSellerOrders(sellerId: string) {
    const orders = await this.prisma.resourceOrder.findMany({
      where: { resource: { sellerId } },
      orderBy: { createdAt: 'desc' },
      include: {
        resource: { select: { id: true, title: true, course: true } },
      },
    });
    const settled = orders.filter((order) =>
      ['paid', 'completed'].includes(order.status),
    );
    return {
      orders: orders.map((order) => ({
        id: order.id,
        status: order.status,
        price: order.price,
        sellerShare: order.sellerShare,
        commission: order.commission,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        resource: order.resource,
      })),
      earnings: {
        pending: settled.reduce((sum, order) => sum + order.sellerShare, 0),
        orderCount: settled.length,
      },
    };
  }

  private async assertDownloadableOrder(orderId: string, buyerId: string) {
    const order = await this.prisma.resourceOrder.findUnique({
      where: { id: orderId },
      include: {
        entitlements: true,
        resource: { select: { id: true, title: true, status: true, deletedAt: true } },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException('Only the buyer can download this order');
    }
    if (!['paid', 'completed'].includes(order.status)) {
      throw new BadRequestException('This order has not been paid yet');
    }
    const entitlement = order.entitlements.find(
      (candidate) => candidate.status === 'active',
    );
    if (!entitlement) {
      throw new ForbiddenException(
        'This purchase is no longer active (revoked or refunded)',
      );
    }
    return { order, entitlement };
  }

  private async resolveDownloadFile(
    resourceId: string,
    fileId?: string,
  ) {
    const clean = await this.fileService.getCleanFiles(resourceId);
    if (clean.length === 0) {
      throw new BadRequestException('No downloadable files are available');
    }
    if (fileId) {
      const file = clean.find((candidate) => candidate.id === fileId);
      if (!file) {
        throw new BadRequestException('Requested file is not available');
      }
      return file;
    }
    // Default: deliver the listing's first clean file; specific files can be
    // requested by id for per-file download links.
    return clean[0];
  }

  /** Mints a short-lived, buyer-only signed download URL and audits it. */
  async issueDownloadUrl(
    orderId: string,
    buyerId: string,
    ttlMinutes?: number,
    fileId?: string,
  ) {
    const { order, entitlement } = await this.assertDownloadableOrder(
      orderId,
      buyerId,
    );
    const file = await this.resolveDownloadFile(order.resource.id, fileId);
    const { token, expiresAt } = mintDownloadToken(
      { entitlementId: entitlement.id, orderId: order.id, fileId: file.id },
      ttlMinutes,
    );
    await this.prisma.auditLog.create({
      data: {
        userId: buyerId,
        action: 'resource.download.url_issued',
        targetType: 'resource',
        targetId: order.resource.id,
        details: `orderId=${order.id} fileId=${file.id} ttlMinutes=${ttlMinutes ?? 10}`,
      },
    });
    await this.analytics?.track('resource_delivered', {
      eventKey: `resource-delivered:${order.id}`,
    });
    return {
      downloadUrl: `/api/v1/resources/downloads/${token}`,
      expiresAt,
      fileName: file.fileName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    };
  }

  /** Streams one clean file after re-checking entitlement/order in the DB. */
  private async recordDownloadFailure(
    outcome: OperationalOutcome,
    severity: 'warning' | 'error' = 'warning',
  ) {
    await this.ops?.record({
      name: 'resource_download_failed',
      outcome,
      severity,
    });
  }

  async downloadByToken(token: string, viewerId?: string) {
    let payload;
    try {
      payload = verifyDownloadToken(token);
    } catch {
      await this.recordDownloadFailure('invalid_token');
      throw new BadRequestException('Invalid download token');
    }
    const order = await this.prisma.resourceOrder.findUnique({
      where: { id: payload.orderId },
      include: {
        entitlements: true,
        resource: { select: { id: true, title: true, status: true, deletedAt: true } },
      },
    });
    if (!order) {
      await this.recordDownloadFailure('invalid_token');
      throw new NotFoundException('Order not found');
    }
    const audit = async (action: string, details: string) => {
      await this.prisma.auditLog.create({
        data: {
          userId: order.buyerId,
          action,
          targetType: 'resource',
          targetId: order.resource.id,
          details: `orderId=${order.id} ${details}`,
        },
      });
    };

    if (isTokenExpired(payload)) {
      await audit('resource.download.expired', 'outcome=expired');
      await this.recordDownloadFailure('expired');
      throw new BadRequestException('Download link has expired');
    }
    if (viewerId && viewerId !== order.buyerId) {
      await audit('resource.download.unauthorized', `outcome=unauthorized viewer=${viewerId}`);
      await this.recordDownloadFailure('unauthorized');
      throw new ForbiddenException('This download link belongs to another buyer');
    }
    if (!['paid', 'completed'].includes(order.status)) {
      await audit('resource.download.unauthorized', 'outcome=order_not_paid');
      await this.recordDownloadFailure('order_not_paid');
      throw new ForbiddenException('This order is no longer valid');
    }
    const entitlement = order.entitlements.find(
      (candidate) => candidate.id === payload.entitlementId,
    );
    if (!entitlement || entitlement.status !== 'active') {
      await audit('resource.download.revoked', 'outcome=entitlement_revoked');
      await this.recordDownloadFailure('revoked');
      throw new ForbiddenException('This purchase is no longer active');
    }
    const file = await this.resolveDownloadFile(order.resource.id, payload.fileId);
    const buffer = await this.fileService.getPrivateFile(file.storageKey);
    if (!buffer) {
      await audit('resource.download.failed', 'outcome=file_missing');
      await this.recordDownloadFailure('file_missing', 'error');
      throw new NotFoundException('File is missing from storage');
    }
    if (
      file.checksumSha256 &&
      createHash('sha256').update(buffer).digest('hex') !== file.checksumSha256
    ) {
      await audit('resource.download.failed', `outcome=checksum_mismatch fileId=${file.id}`);
      await this.recordDownloadFailure('checksum_mismatch', 'error');
      throw new BadRequestException('File failed its integrity check');
    }
    await audit('resource.download.success', `outcome=success fileId=${file.id}`);
    return {
      buffer,
      fileName: file.fileName,
      mimeType: file.mimeType,
      order: { id: order.id, resource: { id: order.resource.id, title: order.resource.title } },
    };
  }

  /** Revokes every active entitlement for a listing's paid orders (takedown). */
  async revokeListingEntitlements(
    resourceId: string,
    reason: string,
    actorId?: string,
  ) {
    const orders = await this.prisma.resourceOrder.findMany({
      where: { resourceId, status: { in: ['paid', 'completed'] } },
      select: { id: true, buyerId: true },
    });
    if (orders.length === 0) {
      return { revoked: 0 };
    }
    const revoked = await this.prisma.entitlement.updateMany({
      where: { orderId: { in: orders.map((order) => order.id) }, status: 'active' },
      data: {
        status: 'revoked',
        revokedAt: new Date(),
        revokedReason: reason,
      },
    });
    if (revoked.count > 0) {
      await this.prisma.auditLog.create({
        data: {
          userId: actorId ?? orders[0].buyerId,
          action: 'resource.entitlement.revoked',
          targetType: 'resource',
          targetId: resourceId,
          details: `reason=${reason} count=${revoked.count}`,
        },
      });
    }
    return { revoked: revoked.count };
  }

  // -------------------------------------------------------------------------
  // Moderation (phase 12 item 7): hide/reject/restore with reason and an
  // immutable ModerationAction + audit record.
  // -------------------------------------------------------------------------

  private moderatorActor(roles: readonly string[]): ResourceListingActor {
    return hasPermission(roles, 'universities:manage') ? 'super_admin' : 'moderator';
  }

  /** Moderator queue: non-deleted listings in need of attention, plus all. */
  async listForModeration(status?: string[]) {
    const where: any = { deletedAt: null };
    if (status && status.length > 0) {
      where.status = { in: status };
    }
    return this.prisma.resource.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        seller: { select: { id: true, name: true, username: true } },
        files: { select: { id: true, status: true, fileName: true, scanReason: true } },
        _count: { select: { resourceOrders: true } },
      },
    });
  }

  async moderateListing(
    resourceId: string,
    action: 'hide' | 'reject' | 'restore',
    moderatorId: string,
    roles: readonly string[],
    reason?: string,
  ) {
    assertPermission(roles, 'resources:moderate');
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { id: true, status: true, deletedAt: true, title: true },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (action !== 'restore' && !reason?.trim()) {
      throw new BadRequestException('A moderation reason is required');
    }
    const transition = listingTransition(
      resource.status as Parameters<typeof transitionResourceListing>[0],
      action,
      this.moderatorActor(roles),
    );

    const updated = await this.prisma.resource.update({
      where: { id: resourceId },
      data: {
        status: transition.state,
        moderationReason: action === 'restore' ? null : reason!.trim(),
      },
    });
    await this.prisma.moderationAction.create({
      data: {
        targetType: 'resource',
        targetId: resourceId,
        action,
        reason: action === 'restore' ? reason?.trim() ?? null : reason!.trim(),
        actorId: moderatorId,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        userId: moderatorId,
        action: 'resource.listing.moderated',
        targetType: 'resource',
        targetId: resourceId,
        details: `action=${action} from=${resource.status} to=${transition.state} reason=${reason ?? ''}`,
      },
    });

    // A rejection takes the content down: paid buyers lose future downloads
    // (refunds are handled separately by finance via the payment refund flow).
    if (action === 'reject') {
      await this.revokeListingEntitlements(resourceId, 'takedown', moderatorId);
    }
    return updated;
  }
}
