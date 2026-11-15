import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import ResourceService from './resource.service';

describe('ResourceService listings', () => {
  const created: any[] = [];
  const prisma = {
    $transaction: jest.fn((input: any) => {
      if (Array.isArray(input)) {
        // Array-style transaction returns the array of results, like Prisma.
        return Promise.all(input);
      }
      return input(transactionClient);
    }),
    resource: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    university: { findUnique: jest.fn() },
    consent: { upsert: jest.fn() },
    auditLog: { create: jest.fn() },
    resourceOrder: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    settings: { findUnique: jest.fn() },
  };
  const transactionClient = {
    resourceOrder: { findUnique: jest.fn(), create: jest.fn() },
    resource: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
  };
  const fileService = {
    refreshPreviewMeta: jest.fn(),
  };
  let firstCreateInput: any;

  const baseListing = {
    id: 'resource-1',
    sellerId: 'seller-1',
    status: 'draft',
    deletedAt: null,
    title: 'جزوه حسابان',
    course: 'Calculus II',
    type: 'notes',
    price: 150000,
    stock: null,
    commissionSnapshot: 12,
    files: [{ status: 'clean' }, { status: 'clean' }],
    previewMeta: { title: 'x' },
    seller: { id: 'seller-1', name: 'Seller', username: 'seller' },
    universityRel: { id: 'uni-1', name: 'UT' },
  };

  let service: ResourceService;

  beforeEach(() => {
    jest.clearAllMocks();
    created.length = 0;
    prisma.settings.findUnique.mockResolvedValue({ key: 'commission_rate', value: '12' });
    prisma.resource.create.mockImplementation(async ({ data }: any) => {
      firstCreateInput = data;
      created.push(data);
      return { id: 'resource-1', ...data };
    });
    prisma.consent.upsert.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    service = new ResourceService(prisma as any, fileService as any);
  });

  describe('createListing', () => {
    const validDto = {
      title: 'جزوه دست‌نویس حسابان ۲',
      course: 'Calculus II',
      type: 'notes' as const,
      price: 150000,
      rightsAttested: true,
    };

    it('requires the rights attestation', async () => {
      await expect(
        service.createListing('seller-1', { ...validDto, rightsAttested: false }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.resource.create).not.toHaveBeenCalled();
    });

    it('creates a draft with commission snapshot, attestation, consent, and audit event', async () => {
      await service.createListing('seller-1', validDto);

      expect(created[0]).toMatchObject({
        sellerId: 'seller-1',
        status: 'draft',
        commissionSnapshot: 12,
        rightsPolicyVersion: 'resource-rights-v1',
        stock: null,
      });
      expect(created[0].rightsAttestedAt).toBeInstanceOf(Date);
      expect(prisma.consent.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_policy_version: {
              userId: 'seller-1',
              policy: 'resource-rights',
              version: 'resource-rights-v1',
            },
          },
        }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'seller-1',
            action: 'resource.listing.created',
          }),
        }),
      );
    });

    it('rejects prohibited resource text in English and Persian', async () => {
      await expect(
        service.createListing('seller-1', { ...validDto, title: 'Scanned textbook of Calculus' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createListing('seller-1', { ...validDto, description: 'پاسخنامه آزمون' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.resource.create).not.toHaveBeenCalled();
    });

    it('rejects prices outside the allowed bounds', async () => {
      await expect(
        service.createListing('seller-1', { ...validDto, price: 500 }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createListing('seller-1', { ...validDto, price: 10_000_001 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects inactive or unknown universities', async () => {
      prisma.university.findUnique.mockResolvedValue({ id: 'uni-1', isActive: false });
      await expect(
        service.createListing('seller-1', { ...validDto, universityId: 'uni-1' }),
      ).rejects.toThrow('approved active university');
      prisma.university.findUnique.mockResolvedValue(null);
      await expect(
        service.createListing('seller-1', { ...validDto, universityId: 'missing' }),
      ).rejects.toThrow('approved active university');
      expect(prisma.resource.create).not.toHaveBeenCalled();
    });
  });

  describe('updateListing', () => {
    it('allows only the seller to update', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        sellerId: 'seller-1',
        status: 'draft',
        deletedAt: null,
        stock: null,
      });
      await expect(
        service.updateListing('resource-1', 'other-user', { title: 'New title' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.resource.update).not.toHaveBeenCalled();
    });

    it('blocks editing deleted listings', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        sellerId: 'seller-1',
        status: 'deleted',
        deletedAt: new Date(),
        stock: null,
      });
      await expect(
        service.updateListing('resource-1', 'seller-1', { title: 'New title' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('publishListing', () => {
    it('publishes a draft with clean files', async () => {
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'draft' });
      prisma.resource.update.mockResolvedValue({ ...baseListing, status: 'published' });

      const result = await service.publishListing('resource-1', 'seller-1');
      expect(result.status).toBe('published');
      expect(prisma.resource.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'resource-1' },
          data: expect.objectContaining({ status: 'published' }),
        }),
      );
      expect(fileService.refreshPreviewMeta).toHaveBeenCalledWith('resource-1');
    });

    it('refuses to publish without at least one clean file', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        ...baseListing,
        files: [{ status: 'quarantined' }],
      });
      await expect(service.publishListing('resource-1', 'seller-1')).rejects.toThrow(
        'scanned-clean file is required',
      );
      prisma.resource.findUnique.mockResolvedValue({
        ...baseListing,
        files: [{ status: 'clean' }, { status: 'rejected' }],
      });
      await expect(service.publishListing('resource-1', 'seller-1')).rejects.toThrow(
        'All files must be clean',
      );
      expect(prisma.resource.update).not.toHaveBeenCalled();
    });

    it('forbids non-owners and wrong-state transitions', async () => {
      prisma.resource.findUnique.mockResolvedValue(baseListing);
      await expect(service.publishListing('resource-1', 'other-user')).rejects.toThrow(
        ForbiddenException,
      );
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'sold_out' });
      await expect(service.publishListing('resource-1', 'seller-1')).rejects.toThrow(
        BadRequestException,
      );
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'hidden' });
      await expect(service.publishListing('resource-1', 'seller-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('deleteListing (soft delete)', () => {
    it('soft deletes and keeps history fields intact', async () => {
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'published' });
      prisma.resource.update.mockResolvedValue({ ...baseListing, status: 'deleted' });
      await service.deleteListing('resource-1', 'seller-1');
      expect(prisma.resource.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) }),
        }),
      );
    });

    it('only allows the owner', async () => {
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'draft' });
      await expect(service.deleteListing('resource-1', 'buyer-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('searchListings (public)', () => {
    it('only searches published listings and returns the safe public shape', async () => {
      prisma.resource.findMany.mockResolvedValue([baseListing]);
      prisma.resource.count.mockResolvedValue(1);

      const result = await service.searchListings({ q: 'calculus' });
      expect(prisma.resource.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'published',
            deletedAt: null,
          }),
        }),
      );
      expect(result.data[0]).not.toHaveProperty('commissionSnapshot');
      expect(result.data[0]).toHaveProperty('previewMeta');
    });
  });

  describe('getPublicListing visibility', () => {
    it('shows published listings to guests without commission data', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        ...baseListing,
        status: 'published',
      });
      const result = await service.getPublicListing('resource-1');
      expect(result.status).toBe('published');
      expect(result).not.toHaveProperty('commissionSnapshot');
    });

    it('hides draft/hidden listings from guests and non-owners', async () => {
      prisma.resource.findUnique.mockResolvedValue({ ...baseListing, status: 'hidden' });
      await expect(service.getPublicListing('resource-1')).rejects.toThrow(NotFoundException);
      await expect(
        service.getPublicListing('resource-1', { id: 'buyer-1', roles: [] }),
      ).rejects.toThrow(NotFoundException);
    });

    it('shows moderation fields to the owner and moderators', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        ...baseListing,
        status: 'hidden',
        moderationReason: 'copyright',
      });
      const ownerView = (await service.getPublicListing('resource-1', {
        id: 'seller-1',
        roles: [],
      })) as any;
      expect(ownerView.moderationReason).toBe('copyright');
      const modView = (await service.getPublicListing('resource-1', {
        id: 'mod-1',
        roles: ['moderator'],
      })) as any;
      expect(modView.moderationReason).toBe('copyright');
    });
  });

  describe('createOrder rechecks', () => {
    const publishedListing = {
      id: 'resource-1',
      title: 'جزوه حسابان',
      course: 'Calculus II',
      type: 'notes',
      price: 150000,
      stock: 2,
      status: 'published',
      deletedAt: null,
      commissionSnapshot: 12,
      sellerId: 'seller-1',
      seller: { id: 'seller-1', name: 'Seller', username: 'seller' },
    };

    it('creates a pending order without decrementing stock', async () => {
      transactionClient.resourceOrder.findUnique.mockResolvedValue(null);
      transactionClient.resource.findUnique.mockResolvedValue(publishedListing);
      transactionClient.user.findUnique.mockResolvedValue({
        id: 'buyer-1',
        name: 'Buyer',
        username: 'buyer',
      });
      transactionClient.resourceOrder.create.mockResolvedValue({ id: 'order-1' });

      const order = await service.createOrder('buyer-1', 'resource-1', 'checkout-1');
      expect(order).toMatchObject({ id: 'order-1' });
      expect(transactionClient.resourceOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            buyerId: 'buyer-1',
            resourceId: 'resource-1',
            status: 'pending',
            price: 150000,
            commission: 18000,
            sellerShare: 132000,
          }),
        }),
      );
    });

    it('blocks self-purchase server-side', async () => {
      transactionClient.resourceOrder.findUnique.mockResolvedValue(null);
      transactionClient.resource.findUnique.mockResolvedValue(publishedListing);
      await expect(
        service.createOrder('seller-1', 'resource-1', 'checkout-1'),
      ).rejects.toThrow('Buying your own listing is not allowed');
    });

    it('rejects listings that are not published, deleted, or sold out', async () => {
      transactionClient.resourceOrder.findUnique.mockResolvedValue(null);
      transactionClient.resource.findUnique.mockResolvedValue({
        ...publishedListing,
        status: 'hidden',
      });
      await expect(
        service.createOrder('buyer-1', 'resource-1', 'checkout-1'),
      ).rejects.toThrow('not available for purchase');

      transactionClient.resource.findUnique.mockResolvedValue({
        ...publishedListing,
        stock: 0,
      });
      await expect(
        service.createOrder('buyer-1', 'resource-1', 'checkout-1'),
      ).rejects.toThrow('sold out');
    });

    it('rejects reusing an idempotency key for different details', async () => {
      transactionClient.resourceOrder.findUnique.mockResolvedValue({
        id: 'order-1',
        buyerId: 'buyer-1',
        resourceId: 'resource-1',
      });
      await expect(
        service.createOrder('buyer-2', 'resource-1', 'checkout-1'),
      ).rejects.toThrow('reused with different details');
    });
  });
});

describe('ResourceService downloads and moderation (phase 12 items 5-7)', () => {
  const prisma = {
    resourceOrder: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    resource: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    entitlement: { updateMany: jest.fn() },
    moderationAction: { create: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  const fileService = {
    getCleanFiles: jest.fn(),
    getPrivateFile: jest.fn(),
    refreshPreviewMeta: jest.fn(),
  };
  const paidOrder = () => ({
    id: 'order-1',
    buyerId: 'buyer-1',
    resourceId: 'resource-1',
    status: 'paid',
    price: 150000,
    sellerShare: 132000,
    commission: 18000,
    createdAt: new Date(),
    paidAt: new Date(),
    entitlements: [
      {
        id: 'ent-1',
        status: 'active',
        revokedAt: null,
        revokedReason: null,
      },
    ],
    resource: { id: 'resource-1', title: 'جزوه حسابان', status: 'published', deletedAt: null },
  });
  const cleanFile = () => ({
    id: 'file-1',
    resourceId: 'resource-1',
    storageKey: 'resources/resource-1/file-1.pdf',
    fileName: 'jazve.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 10,
    status: 'clean',
    checksumSha256: null as string | null,
  });
  let order: ReturnType<typeof paidOrder>;
  let service: ResourceService;

  beforeAll(() => {
    process.env.RESOURCE_DOWNLOAD_SECRET = 'test-download-secret-0123456789';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    order = paidOrder();
    service = new ResourceService(prisma as any, fileService as any);
    prisma.resourceOrder.findUnique.mockImplementation(async ({ where }) =>
      where.id === 'order-1' ? order : null,
    );
    prisma.resourceOrder.findMany.mockResolvedValue([]);
    prisma.entitlement.updateMany.mockResolvedValue({ count: 1 });
    prisma.resource.update.mockImplementation(async ({ data }: any) => ({
      id: 'resource-1',
      ...data,
    }));
    prisma.moderationAction.create.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    fileService.getCleanFiles.mockResolvedValue([cleanFile()]);
    fileService.getPrivateFile.mockResolvedValue(Buffer.from('%PDF-1.4 test'));
  });

  describe('getPurchases / getSellerOrders', () => {
    it('maps purchases with their entitlement', async () => {
      prisma.resourceOrder.findMany.mockResolvedValue([order]);
      const purchases = await service.getPurchases('buyer-1');
      expect(purchases[0]).toMatchObject({
        id: 'order-1',
        entitlement: { status: 'active' },
        resource: { title: 'جزوه حسابان' },
      });
    });

    it('summarises seller earnings from settled orders only', async () => {
      prisma.resourceOrder.findMany.mockResolvedValue([
        order,
        { ...order, id: 'order-2', status: 'pending', sellerShare: 88000 },
      ]);
      const result = await service.getSellerOrders('seller-1');
      expect(result.orders).toHaveLength(2);
      expect(result.earnings).toEqual({ pending: 132000, orderCount: 1 });
    });
  });

  describe('issueDownloadUrl', () => {
    it('mints a short-lived buyer-only URL and audits it', async () => {
      const result = await service.issueDownloadUrl('order-1', 'buyer-1', 5);
      expect(result.downloadUrl).toMatch(/^\/api\/v1\/resources\/downloads\//);
      expect(result.fileName).toBe('jazve.pdf');
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.download.url_issued',
            userId: 'buyer-1',
          }),
        }),
      );
    });

    it('rejects other users, unpaid orders, and revoked entitlements', async () => {
      await expect(
        service.issueDownloadUrl('order-1', 'stranger-1'),
      ).rejects.toThrow(ForbiddenException);

      order.status = 'pending';
      await expect(service.issueDownloadUrl('order-1', 'buyer-1')).rejects.toThrow(
        'has not been paid',
      );

      order.status = 'paid';
      order.entitlements[0].status = 'revoked';
      await expect(service.issueDownloadUrl('order-1', 'buyer-1')).rejects.toThrow(
        'no longer active',
      );
    });

    it('requires a fileId when the listing has multiple clean files', async () => {
      fileService.getCleanFiles.mockResolvedValue([cleanFile(), cleanFile()]);
      await expect(service.issueDownloadUrl('order-1', 'buyer-1')).rejects.toThrow(
        'one by one',
      );
      const result = await service.issueDownloadUrl('order-1', 'buyer-1', 10, 'file-1');
      expect(result.fileName).toBe('jazve.pdf');
    });
  });

  describe('downloadByToken', () => {
    const mint = async () =>
      (await service.issueDownloadUrl('order-1', 'buyer-1', 10)).downloadUrl.split(
        '/downloads/',
      )[1];

    it('streams the clean file to the buyer and audits the outcome', async () => {
      const token = await mint();
      const result = await service.downloadByToken(token, 'buyer-1');
      expect(result.buffer.toString()).toContain('%PDF');
      expect(result.mimeType).toBe('application/pdf');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.download.success',
          }),
        }),
      );
    });

    it('rejects expired links and audits the outcome', async () => {
      jest.useFakeTimers();
      const token = await mint();
      jest.setSystemTime(Date.now() + 11 * 60 * 1000);
      await expect(service.downloadByToken(token, 'buyer-1')).rejects.toThrow(
        'expired',
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'resource.download.expired' }),
        }),
      );
      jest.useRealTimers();
    });

    it('rejects another user presenting the buyer link', async () => {
      const token = await mint();
      await expect(service.downloadByToken(token, 'stranger-1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.download.unauthorized',
          }),
        }),
      );
    });

    it('rejects refunded/taken-down purchases even with a valid link', async () => {
      const token = await mint();
      order.entitlements[0].status = 'revoked';
      await expect(service.downloadByToken(token, 'buyer-1')).rejects.toThrow(
        'no longer active',
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'resource.download.revoked' }),
        }),
      );

      order.entitlements[0].status = 'active';
      order.status = 'cancelled';
      await expect(service.downloadByToken(token, 'buyer-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('verifies file integrity against the stored checksum', async () => {
      const file = cleanFile();
      file.checksumSha256 = 'deadbeef';
      fileService.getCleanFiles.mockResolvedValue([file]);
      const token = await mint();
      await expect(service.downloadByToken(token, 'buyer-1')).rejects.toThrow(
        'integrity check',
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.download.failed',
          }),
        }),
      );
    });
  });

  describe('moderation', () => {
    const hiddenListing = () => ({
      id: 'resource-1',
      status: 'published',
      deletedAt: null,
      title: 'جزوه حسابان',
    });

    it('allows only moderators with resources:moderate', async () => {
      prisma.resource.findUnique.mockResolvedValue(hiddenListing());
      await expect(
        service.moderateListing('resource-1', 'hide', 'mod-1', [], 'copyright'),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.moderateListing('resource-1', 'hide', 'mod-1', ['moderator'], 'copyright'),
      ).resolves.toMatchObject({ status: 'hidden' });
    });

    it('requires a reason for hide/reject and records ModerationAction + audit', async () => {
      prisma.resource.findUnique.mockResolvedValue(hiddenListing());
      await expect(
        service.moderateListing('resource-1', 'hide', 'mod-1', ['moderator'], '  '),
      ).rejects.toThrow('reason is required');

      await service.moderateListing(
        'resource-1',
        'hide',
        'mod-1',
        ['moderator'],
        'copyright complaint',
      );
      expect(prisma.resource.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'hidden',
            moderationReason: 'copyright complaint',
          }),
        }),
      );
      expect(prisma.moderationAction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            targetType: 'resource',
            action: 'hide',
            reason: 'copyright complaint',
            actorId: 'mod-1',
          }),
        }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.listing.moderated',
          }),
        }),
      );
    });

    it('rejecting a listing revokes future downloads but keeps evidence', async () => {
      prisma.resource.findUnique.mockResolvedValue(hiddenListing());
      prisma.resourceOrder.findMany.mockResolvedValue([
        { id: 'order-1', buyerId: 'buyer-1' },
      ]);
      await service.moderateListing(
        'resource-1',
        'reject',
        'mod-1',
        ['moderator'],
        'infringing content',
      );
      expect(prisma.entitlement.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orderId: { in: ['order-1'] }, status: 'active' },
          data: expect.objectContaining({
            status: 'revoked',
            revokedReason: 'takedown',
          }),
        }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.entitlement.revoked',
          }),
        }),
      );
    });

    it('restore clears the moderation reason and allows re-editing', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        ...hiddenListing(),
        status: 'hidden',
      });
      await service.moderateListing(
        'resource-1',
        'restore',
        'mod-1',
        ['moderator'],
      );
      expect(prisma.resource.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'published',
            moderationReason: null,
          }),
        }),
      );
    });
  });
});
