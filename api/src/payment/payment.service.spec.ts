import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import PaymentService from './payment.service';

describe('PaymentService fake payment flows', () => {
  const callbacks = new Map<string, Record<string, unknown>>();
  const paymentRequests = new Map<string, Record<string, unknown>>();
  const booking = {
    id: 'booking-1',
    learnerId: 'learner-1',
    tutorId: 'tutor-1',
    status: 'confirmed',
    priceTotal: 1000,
    commission: 120,
    tutorShare: 880,
  };
  const payment = {
    id: 'payment-1',
    bookingId: 'booking-1',
    type: 'class',
    amount: 1000,
    commission: 120,
    tutorShare: 880,
    status: 'pending',
    provider: 'fake',
    providerRef: null as string | null,
    booking: {
      id: 'booking-1',
      learnerId: 'learner-1',
      tutorId: 'tutor-1',
      status: 'payment_pending',
    },
  };
  const resourcePayment = {
    id: 'payment-r1',
    bookingId: null,
    resourceOrderId: 'order-r1',
    type: 'resource',
    amount: 2000,
    commission: 240,
    tutorShare: 1760,
    status: 'pending',
    provider: 'fake',
    providerRef: null as string | null,
    createdById: 'buyer-1',
    booking: null,
  };
  const prisma = {
    payment: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    paymentCallback: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    resourceOrder: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    resource: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    entitlement: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    booking: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };
  const ledgerPosting = {
    post: jest.fn().mockResolvedValue({}),
    postInTransaction: jest.fn().mockResolvedValue({}),
  };
  const ops = { record: jest.fn().mockResolvedValue(undefined) };
  let fakeProvider: {
    name: string;
    createPayment: jest.Mock;
    normalizeError?: jest.Mock;
  };
  let transactionTail: Promise<void>;
  prisma.$transaction.mockImplementation(
    (callback: (transaction: typeof prisma) => Promise<unknown>) => {
      const current = transactionTail.then(() => callback(prisma));
      transactionTail = current.then(
        () => undefined,
        () => undefined,
      );
      return current;
    },
  );
  let service: PaymentService;
  const settings = { isCheckoutPaused: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    settings.isCheckoutPaused.mockResolvedValue(false);
    callbacks.clear();
    paymentRequests.clear();
    transactionTail = Promise.resolve();
    Object.assign(payment, {
      status: 'pending',
      provider: 'fake',
      providerRef: null,
    });
    Object.assign(resourcePayment, {
      status: 'pending',
      provider: 'fake',
      providerRef: null,
    });

    prisma.payment.findUnique.mockImplementation(
      async ({ where }: { where: { id?: string; idempotencyKey?: string } }) =>
        where.idempotencyKey
          ? (paymentRequests.get(where.idempotencyKey) ?? null)
          : where.id === resourcePayment.id
            ? { ...resourcePayment, booking: null }
            : { ...payment, booking: { ...booking } },
    );
    prisma.payment.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        const created = { id: 'payment-new', ...data, booking: { ...booking } };
        if (typeof data.idempotencyKey === 'string') {
          paymentRequests.set(data.idempotencyKey, created);
        }
        return created;
      },
    );
    prisma.payment.findFirst.mockImplementation(async () => ({
      ...payment,
      booking: { ...booking },
    }));
    prisma.payment.update.mockImplementation(async ({ data }) => {
      Object.assign(payment, data);
      return { ...payment };
    });
    prisma.payment.updateMany.mockImplementation(async ({ where, data }) => {
      const target = where.id === resourcePayment.id ? resourcePayment : payment;
      if (target.status !== where.status) {
        return { count: 0 };
      }
      Object.assign(target, data);
      return { count: 1 };
    });
    Object.assign(booking, { status: 'payment_pending' });
    prisma.booking.findUnique.mockImplementation(async () => ({ ...booking }));
    prisma.booking.updateMany.mockImplementation(async ({ where, data }) => {
      if (booking.status !== where.status) return { count: 0 };
      Object.assign(booking, data);
      return { count: 1 };
    });
    prisma.paymentCallback.findUnique.mockImplementation(
      async ({ where }: { where: { idempotencyKey: string } }) =>
        callbacks.get(where.idempotencyKey) ?? null,
    );
    prisma.paymentCallback.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        callbacks.set(data.idempotencyKey as string, data);
        return data;
      },
    );
    prisma.paymentCallback.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { idempotencyKey: string };
        data: Record<string, unknown>;
      }) => {
        const callback = callbacks.get(where.idempotencyKey);
        if (callback) {
          Object.assign(callback, data);
        }
        return callback;
      },
    );
    ledgerPosting.postInTransaction.mockResolvedValue({});
    fakeProvider = {
      name: 'fake',
      createPayment: jest.fn().mockResolvedValue({
        providerRef: 'fake_ref_new',
        redirectUrl: 'http://localhost:3000/payment/fake/fake_ref_new',
        rawResponse: { providerRef: 'fake_ref_new' },
      }),
    };
    const providerFactory = {
      getProvider: jest.fn().mockReturnValue(fakeProvider),
    };
    service = new PaymentService(
      prisma as any,
      ledgerPosting as any,
      providerFactory as any,
      settings as any,
      undefined,
      undefined,
      undefined,
      ops as any,
    );
  });

  it('blocks new payments while checkout is paused and preserves browsing', async () => {
    settings.isCheckoutPaused.mockResolvedValue(true);
    await expect(
      service.createPayment({
        bookingId: 'booking-1',
        type: 'class',
        provider: 'fake',
        actorId: 'learner-1',
        idempotencyKey: 'checkout:paused',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(prisma.payment.create).not.toHaveBeenCalled();
  });

  it.each([
    ['learner', 'learner-1', [], true],
    ['tutor', 'tutor-1', [], true],
    ['non-owner', 'outsider', [], false],
    ['guest role', 'outsider', ['guest'], false],
    ['moderator', 'outsider', ['moderator'], false],
    ['finance admin', 'outsider', ['finance-admin'], true],
    ['super admin', 'outsider', ['super-admin'], true],
  ] as const)(
    '%s payment read follows participant and role permissions',
    async (_case, actorId, roles, allowed) => {
      const request = service.findById('payment-1', actorId, roles);
      if (allowed) {
        await expect(request).resolves.toMatchObject({ id: 'payment-1' });
      } else {
        await expect(request).rejects.toThrow(ForbiddenException);
      }
    },
  );

  it('accepts only positive integer payments with a balanced split', async () => {
    Object.assign(booking, { status: 'confirmed' });
    await service.createPayment({
      bookingId: 'booking-1',
      type: 'class',
      amount: 1000,
      commission: 120,
      tutorShare: 880,
      provider: 'fake',
      actorId: 'learner-1',
      idempotencyKey: 'checkout:1',
    });

    expect(prisma.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          createdById: 'learner-1',
          idempotencyKey: 'checkout:1',
        }),
      }),
    );
    expect(booking.status).toBe('payment_pending');
    await expect(
      service.createPayment({
        bookingId: 'booking-1',
        type: 'class',
        amount: 1000,
        commission: 100,
        tutorShare: 800,
        provider: 'fake',
        actorId: 'learner-1',
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createPayment({
        type: 'class',
        amount: 1000,
        commission: 120,
        tutorShare: 880,
        provider: 'fake',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolves class amounts server-side from the booking', async () => {
    Object.assign(booking, { status: 'confirmed' });
    await service.createPayment({
      bookingId: 'booking-1',
      type: 'class',
      provider: 'fake',
      actorId: 'learner-1',
      idempotencyKey: 'checkout:server-side',
    });

    expect(prisma.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 1000,
          commission: 120,
          tutorShare: 880,
        }),
      }),
    );
  });

  it('rejects a class payment started by a non-learner', async () => {
    Object.assign(booking, { status: 'confirmed' });
    await expect(
      service.createPayment({
        bookingId: 'booking-1',
        type: 'class',
        provider: 'fake',
        actorId: 'tutor-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolves resource amounts server-side from a pending order', async () => {
    const pendingOrder = {
      id: 'order-1',
      buyerId: 'learner-1',
      resourceId: 'resource-1',
      status: 'pending',
      price: 2000,
      commission: 0,
      sellerShare: 0,
    };
    prisma.resourceOrder.findUnique.mockResolvedValue(pendingOrder);
    prisma.resource.findUnique.mockResolvedValue({
      id: 'resource-1',
      sellerId: 'seller-1',
      status: 'published',
      price: 2000,
      stock: null,
      deletedAt: null,
    });
    prisma.resourceOrder.updateMany.mockImplementation(
      async ({ where, data }) => {
        if (pendingOrder.status !== where.status) return { count: 0 };
        Object.assign(pendingOrder, data);
        return { count: 1 };
      },
    );
    await expect(
      service.createPayment({
        resourceOrderId: 'order-1',
        type: 'resource',
        provider: 'fake',
        actorId: 'learner-1',
      }),
    ).resolves.toMatchObject({
      amount: 2000,
      commission: 240,
      tutorShare: 1760,
    });

    await expect(
      service.createPayment({
        resourceOrderId: 'order-1',
        type: 'resource',
        provider: 'fake',
        actorId: 'tutor-1',
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.resourceOrder.findUnique.mockResolvedValue({
      ...pendingOrder,
      status: 'completed',
    });
    await expect(
      service.createPayment({
        resourceOrderId: 'order-1',
        type: 'resource',
        provider: 'fake',
        actorId: 'learner-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  describe('resource checkout (phase 12)', () => {
    const order = {
      id: 'order-r1',
      buyerId: 'buyer-1',
      resourceId: 'resource-1',
      status: 'pending',
      price: 2000,
      commission: 240,
      sellerShare: 1760,
    };
    const listing = {
      id: 'resource-1',
      sellerId: 'seller-1',
      status: 'published',
      price: 2000,
      stock: 2 as number | null,
      deletedAt: null,
    };

    beforeEach(() => {
      Object.assign(resourcePayment, { status: 'pending' });
      Object.assign(order, { status: 'pending' });
      Object.assign(listing, { status: 'published', stock: 2 });
      prisma.resourceOrder.findUnique.mockResolvedValue(order);
      prisma.resource.findUnique.mockResolvedValue(listing);
      prisma.resource.updateMany.mockImplementation(
        async ({ where, data }) => {
          if (
            where.stock?.gt !== undefined &&
            (listing.stock ?? 0) <= where.stock.gt
          ) {
            return { count: 0 };
          }
          if (data.stock?.decrement) {
            listing.stock = (listing.stock as number) - data.stock.decrement;
          } else if (data.stock?.increment) {
            listing.stock = listing.stock + data.stock.increment;
          } else if (typeof data.stock === 'number') {
            listing.stock = data.stock;
          }
          if (data.status) listing.status = data.status;
          return { count: 1 };
        },
      );
      prisma.resourceOrder.updateMany.mockImplementation(
        async ({ where, data }) => {
          if (order.status !== where.status) return { count: 0 };
          Object.assign(order, data);
          return { count: 1 };
        },
      );
      prisma.entitlement.upsert.mockResolvedValue({ id: 'ent-1' });
      prisma.entitlement.updateMany.mockResolvedValue({ count: 1 });
    });

    it('confirms atomically: stock decrement, ledger, entitlement, audit', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');

      expect(listing.stock).toBe(1);
      expect(order.status).toBe('paid');
      expect(resourcePayment.status).toBe('held');
      expect(prisma.entitlement.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orderId: 'order-r1' },
          create: expect.objectContaining({
            buyerId: 'buyer-1',
            status: 'active',
            idempotencyKey: 'entitlement:order-r1',
          }),
        }),
      );
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'payment-confirm:payment-r1',
          referenceType: 'payment-confirm',
          entries: expect.arrayContaining([
            expect.objectContaining({
              accountCode: 'seller_pending:seller-1',
              credit: 1760,
            }),
            expect.objectContaining({
              accountCode: 'platform_commission',
              credit: 240,
            }),
          ]),
        }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'resource.entitlement.created',
          }),
        }),
      );
    });

    it('a repeated provider callback stays idempotent', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      const ledgerCallsAfterFirst =
        ledgerPosting.postInTransaction.mock.calls.length;
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      expect(ledgerPosting.postInTransaction.mock.calls.length).toBe(
        ledgerCallsAfterFirst,
      );
      expect(order.status).toBe('paid');
      expect(listing.stock).toBe(1);
    });

    it('only one buyer can take the last unit', async () => {
      listing.stock = 0;
      await expect(
        service.confirmPayment('payment-r1', 'fake_ref_r1'),
      ).rejects.toThrow('Listing is sold out');
      expect(order.status).toBe('pending');
    });

    it('rejects when the listing changed before payment', async () => {
      prisma.resource.findUnique.mockResolvedValue({
        ...listing,
        price: 999,
      });
      await expect(
        service.confirmPayment('payment-r1', 'fake_ref_r1'),
      ).rejects.toThrow('price changed before payment');

      prisma.resource.findUnique.mockResolvedValue({
        ...listing,
        status: 'hidden',
      });
      await expect(
        service.confirmPayment('payment-r1', 'fake_ref_r1'),
      ).rejects.toThrow('Listing changed before payment');

      prisma.resource.findUnique.mockResolvedValue({
        ...listing,
        sellerId: 'buyer-1',
      });
      await expect(
        service.confirmPayment('payment-r1', 'fake_ref_r1'),
      ).rejects.toThrow('Invalid order');
      expect(order.status).toBe('pending');
    });

    it('moves sold-out listings out of published when the last unit sells', async () => {
      listing.stock = 1;
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      expect(listing.stock).toBe(0);
      expect(listing.status).toBe('sold_out');
    });

    it('release moves seller_pending to seller_withdrawable once', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      resourcePayment.tutorShare = 1760;
      await service.releasePayment('payment-r1', 'buyer-1');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'payment-release:payment-r1',
          entries: expect.arrayContaining([
            expect.objectContaining({
              accountCode: 'seller_withdrawable:seller-1',
              credit: 1760,
            }),
          ]),
        }),
      );
      expect(resourcePayment.status).toBe('released');
    });

    it('release is forbidden for non-participants', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      await expect(
        service.releasePayment('payment-r1', 'stranger-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('refund posts reversal entries, revokes the entitlement, and restores stock', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      listing.stock = 0;
      listing.status = 'sold_out';
      await service.refundPayment('payment-r1', 2000, 'buyer-1', []);

      expect(resourcePayment.status).toBe('refunded');
      expect(order.status).toBe('cancelled');
      expect(prisma.entitlement.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orderId: 'order-r1', status: 'active' },
          data: expect.objectContaining({
            status: 'revoked',
            revokedReason: 'refund',
          }),
        }),
      );
      expect(listing.stock).toBe(1);
      expect(listing.status).toBe('published');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'payment-refund:payment-r1',
          entries: expect.arrayContaining([
            expect.objectContaining({
              accountCode: 'provider_clearing',
              credit: 2000,
            }),
          ]),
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

    it('refund is allowed for the buyer or a finance admin, nobody else', async () => {
      await service.confirmPayment('payment-r1', 'fake_ref_r1');
      await expect(
        service.refundPayment('payment-r1', 2000, 'stranger-1', []),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.refundPayment('payment-r1', 2000, 'finance-1', ['finance-admin']),
      ).resolves.toMatchObject({ status: 'refunded' });
    });
  });

  it('returns an existing payment only for a matching idempotency request', async () => {
    const data = {
      bookingId: 'booking-1',
      type: 'class' as const,
      amount: 1000,
      commission: 120,
      tutorShare: 880,
      provider: 'fake',
      actorId: 'learner-1',
      idempotencyKey: 'checkout:repeat',
    };
    const created = await service.createPayment(data);
    const repeated = await service.createPayment(data);

    expect(repeated).toEqual(created);
    expect(prisma.payment.create).toHaveBeenCalledTimes(1);
    await expect(
      service.createPayment({ ...data, amount: 1200 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a buyer confirmation with the wrong provider reference', async () => {
    Object.assign(payment, {
      status: 'pending',
      provider: 'fake',
      providerRef: 'fake_created_ref',
    });
    Object.assign(booking, { status: 'payment_pending' });

    await expect(
      service.confirmPayment(
        payment.id,
        'fake_attacker_ref',
        undefined,
        undefined,
        'learner-1',
      ),
    ).rejects.toThrow('Provider reference does not match this payment');
    expect(payment.status).toBe('pending');
    expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
  });

  it('rejects buyer confirmation for a non-demo provider', async () => {
    Object.assign(payment, {
      status: 'pending',
      provider: 'external',
      providerRef: 'external_ref',
    });
    Object.assign(booking, { status: 'payment_pending' });

    await expect(
      service.confirmPayment(
        payment.id,
        'external_ref',
        undefined,
        undefined,
        'learner-1',
      ),
    ).rejects.toThrow('can only be confirmed by its provider webhook');
    expect(payment.status).toBe('pending');
  });

  it('ignores a client-supplied fee on a buyer confirmation', async () => {
    Object.assign(payment, {
      status: 'pending',
      provider: 'fake',
      providerRef: 'fake_created_ref',
    });
    Object.assign(booking, { status: 'payment_pending' });

    await service.confirmPayment(
      payment.id,
      'fake_created_ref',
      999_999,
      undefined,
      'learner-1',
    );

    expect(payment.status).toBe('held');
    expect(ledgerPosting.postInTransaction).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ referenceType: 'provider-fee' }),
    );
  });

  it('simulates a successful payment and posts the commission once', async () => {
    await expect(
      service.simulatePayment(payment.id, 'success'),
    ).resolves.toMatchObject({
      status: 'held',
      providerRef: `fake_${payment.id}`,
    });

    expect(prisma.payment.updateMany).toHaveBeenCalledTimes(1);
    expect(booking.status).toBe('paid');
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        idempotencyKey: 'payment-confirm:payment-1',
        entries: expect.arrayContaining([
          expect.objectContaining({
            accountCode: 'provider_clearing',
            debit: 1000,
          }),
          expect.objectContaining({
            accountCode: 'platform_commission',
            credit: 120,
          }),
        ]),
      }),
    );
  });

  it('simulates successful and duplicate callbacks without duplicate ledger entries', async () => {
    await expect(
      service.simulatePayment(payment.id, 'duplicate'),
    ).resolves.toMatchObject({
      status: 'held',
    });

    expect(prisma.payment.updateMany).toHaveBeenCalledTimes(1);
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
  });

  it('keeps delayed payments pending until a later success callback', async () => {
    await expect(
      service.simulatePayment(payment.id, 'delayed'),
    ).resolves.toMatchObject({
      status: 'pending',
      providerRef: 'fake_payment-1',
    });

    await expect(
      service.handleWebhook('fake', 'fake_payment-1', 'success'),
    ).resolves.toMatchObject({ status: 'held' });
    await expect(
      service.handleWebhook('fake', 'fake_payment-1', 'success'),
    ).resolves.toMatchObject({ status: 'held' });
    await expect(
      service.handleWebhook('fake', 'fake_payment-1', 'success', 5),
    ).rejects.toThrow(BadRequestException);

    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
    expect(callbacks.size).toBe(1);
  });

  it.each([
    ['cancel', 'cancelled'],
    ['failure', 'failed'],
  ] as const)(
    'records a fake %s as %s without creating a refund',
    async (scenario, status) => {
      await expect(
        service.simulatePayment(payment.id, scenario),
      ).resolves.toMatchObject({
        status,
      });

      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
    },
  );

  it('simulates refund and payout from a successful fake payment', async () => {
    await expect(
      service.simulatePayment(payment.id, 'refund'),
    ).resolves.toMatchObject({
      status: 'refunded',
    });
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(2);

    jest.clearAllMocks();
    Object.assign(payment, { status: 'pending', providerRef: null });
    Object.assign(booking, { status: 'payment_pending' });
    await expect(
      service.simulatePayment(payment.id, 'payout'),
    ).resolves.toMatchObject({
      status: 'released',
    });
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(2);
  });

  it('does not simulate a non-fake provider or accept an excessive refund', async () => {
    Object.assign(payment, { provider: 'external' });
    await expect(
      service.simulatePayment(payment.id, 'success'),
    ).rejects.toThrow(BadRequestException);

    Object.assign(payment, { provider: 'fake', status: 'held' });
    await expect(
      service.refundPayment(payment.id, payment.amount + 1),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces cancellation timing for buyer class refunds', async () => {
    Object.assign(payment, { status: 'held' });
    Object.assign(booking, {
      status: 'paid',
      startTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
    });

    await expect(
      service.refundPayment(payment.id, payment.amount, 'learner-1'),
    ).rejects.toThrow('Late cancellation refund cannot exceed');

    Object.assign(booking, {
      startTime: new Date(Date.now() - 60 * 60 * 1000),
    });
    await expect(
      service.refundPayment(payment.id, 1, 'learner-1'),
    ).rejects.toThrow('already started');
    expect(payment.status).toBe('held');
  });

  it('rejects payment release and refund attempts from the wrong actor', async () => {
    Object.assign(payment, { status: 'held' });

    await expect(
      service.releasePayment(payment.id, 'learner-1'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.refundPayment(payment.id, 100, 'tutor-1'),
    ).rejects.toThrow(BadRequestException);
    expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
  });

  it('omits zero-value split lines for small partial refunds', async () => {
    Object.assign(payment, { status: 'held' });
    Object.assign(booking, { status: 'paid' });
    await service.refundPayment(payment.id, 1);

    expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        idempotencyKey: 'payment-refund:payment-1',
        entries: [
          expect.objectContaining({
            accountCode: 'platform_commission',
            debit: 1,
          }),
          expect.objectContaining({
            accountCode: 'provider_clearing',
            credit: 1,
          }),
        ],
      }),
    );
  });

  it('does not post twice for repeated releases', async () => {
    Object.assign(payment, { status: 'held' });

    await Promise.all([
      service.releasePayment(payment.id),
      service.releasePayment(payment.id),
    ]);

    expect(payment.status).toBe('released');
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
  });

  it('does not post twice for repeated refunds', async () => {
    Object.assign(payment, { status: 'held' });
    Object.assign(booking, { status: 'paid' });

    await Promise.all([
      service.refundPayment(payment.id, payment.amount),
      service.refundPayment(payment.id, payment.amount),
    ]);

    expect(payment.status).toBe('refunded');
    expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
  });

  it('records sanitized provider errors without leaking contact data', async () => {
    Object.assign(booking, { status: 'confirmed' });
    fakeProvider.createPayment.mockRejectedValueOnce(
      new Error('gateway timeout for learner@example.com token=abc123'),
    );

    await expect(
      service.createPayment({
        bookingId: 'booking-1',
        type: 'class',
        provider: 'fake',
        actorId: 'learner-1',
        idempotencyKey: 'checkout:provider-error',
      }),
    ).rejects.toThrow('gateway timeout');

    expect(ops.record).toHaveBeenCalledWith({
      name: 'payment_provider_error',
      outcome: 'permanent',
      severity: 'error',
      details: 'Error: gateway timeout for [email] token=[redacted]',
    });
  });

  it('records unexpected release failures with sanitized details', async () => {
    prisma.$transaction.mockRejectedValueOnce(new Error('database offline'));

    await expect(service.releasePayment('payment-1')).rejects.toThrow(
      'database offline',
    );

    expect(ops.record).toHaveBeenCalledWith({
      name: 'payment_release_failed',
      outcome: 'failure',
      severity: 'error',
      details: 'Error: database offline',
    });
  });
});
