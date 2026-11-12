import { BadRequestException, ForbiddenException } from '@nestjs/common';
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

  beforeEach(() => {
    jest.clearAllMocks();
    callbacks.clear();
    paymentRequests.clear();
    transactionTail = Promise.resolve();
    Object.assign(payment, {
      status: 'pending',
      provider: 'fake',
      providerRef: null,
    });

    prisma.payment.findUnique.mockImplementation(
      async ({ where }: { where: { id?: string; idempotencyKey?: string } }) =>
        where.idempotencyKey
          ? (paymentRequests.get(where.idempotencyKey) ?? null)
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
      if (payment.status !== where.status) {
        return { count: 0 };
      }
      Object.assign(payment, data);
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
    const fakeProvider = {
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
    );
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
    prisma.resourceOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      buyerId: 'learner-1',
      status: 'pending',
      price: 2000,
    });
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

    prisma.resourceOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      buyerId: 'learner-1',
      status: 'pending',
      price: 2000,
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
      id: 'order-1',
      buyerId: 'learner-1',
      status: 'completed',
      price: 2000,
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
});
