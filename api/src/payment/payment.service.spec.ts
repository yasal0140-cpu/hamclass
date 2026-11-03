import { BadRequestException } from '@nestjs/common';
import PaymentService from './payment.service';

describe('PaymentService fake payment flows', () => {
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
    booking: { learnerId: 'learner-1', tutorId: 'tutor-1' },
  };
  const prisma = {
    payment: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const ledgerPosting = { post: jest.fn().mockResolvedValue({}) };
  let service: PaymentService;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(payment, {
      status: 'pending',
      provider: 'fake',
      providerRef: null,
    });
    prisma.payment.findUnique.mockImplementation(async () => ({ ...payment }));
    prisma.payment.findFirst.mockImplementation(async () => ({ ...payment }));
    prisma.payment.update.mockImplementation(async ({ data }) => {
      Object.assign(payment, data);
      return { ...payment };
    });
    ledgerPosting.post.mockResolvedValue({});
    service = new PaymentService(prisma as any, ledgerPosting as any);
  });

  it('accepts only positive integer payments with a balanced split', async () => {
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
    await expect(
      service.createPayment({
        type: 'class',
        amount: 1000,
        commission: 100,
        tutorShare: 800,
        provider: 'fake',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('simulates a successful payment and posts the commission once', async () => {
    await expect(
      service.simulatePayment(payment.id, 'success'),
    ).resolves.toMatchObject({
      status: 'held',
      providerRef: `fake_${payment.id}`,
    });

    expect(prisma.payment.update).toHaveBeenCalledTimes(1);
    expect(ledgerPosting.post).toHaveBeenCalledTimes(1);
    expect(ledgerPosting.post).toHaveBeenCalledWith(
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

    expect(prisma.payment.update).toHaveBeenCalledTimes(1);
    expect(ledgerPosting.post).toHaveBeenCalledTimes(1);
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

    expect(ledgerPosting.post).toHaveBeenCalledTimes(1);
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

      expect(ledgerPosting.post).not.toHaveBeenCalled();
    },
  );

  it('simulates refund and payout from a successful fake payment', async () => {
    await expect(
      service.simulatePayment(payment.id, 'refund'),
    ).resolves.toMatchObject({
      status: 'refunded',
    });
    expect(ledgerPosting.post).toHaveBeenCalledTimes(2);

    jest.clearAllMocks();
    Object.assign(payment, { status: 'pending', providerRef: null });
    await expect(
      service.simulatePayment(payment.id, 'payout'),
    ).resolves.toMatchObject({
      status: 'released',
    });
    expect(ledgerPosting.post).toHaveBeenCalledTimes(2);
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

  it('omits zero-value split lines for small partial refunds', async () => {
    Object.assign(payment, { status: 'held' });
    await service.refundPayment(payment.id, 1);

    expect(ledgerPosting.post).toHaveBeenCalledWith(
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
});
