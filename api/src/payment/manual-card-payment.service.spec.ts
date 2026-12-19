import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import PaymentService from './payment.service';
import { ManualCardPaymentAdapter } from './manual-card-payment.adapter';

describe('PaymentService manual card-to-card flow', () => {
  const booking = {
    id: 'booking-1',
    learnerId: 'learner-1',
    tutorId: 'tutor-1',
    status: 'confirmed',
    priceTotal: 1000,
    commission: 120,
    tutorShare: 880,
    startTime: new Date(Date.now() + 72 * 60 * 60 * 1000),
    endTime: new Date(Date.now() + 73 * 60 * 60 * 1000),
    adSnapshot: { courseTitle: 'Calculus' },
  };
  let payment: Record<string, any> | null = null;
  const prisma = {
    payment: {
      findUnique: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    booking: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({
        email: 'learner@example.com',
        name: 'Learner',
      }),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };
  const ledgerPosting = {
    postInTransaction: jest.fn().mockResolvedValue({}),
  };
  const settings = { isCheckoutPaused: jest.fn().mockResolvedValue(false) };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const outbox = {
    enqueue: jest.fn().mockResolvedValue({}),
    kick: jest.fn(),
  };
  const analytics = { track: jest.fn().mockResolvedValue(undefined) };
  let adapter: ManualCardPaymentAdapter;
  let createPaymentSpy: jest.SpyInstance;
  let providerFactory: { getProvider: jest.Mock };
  let service: PaymentService;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(booking, {
      status: 'confirmed',
      startTime: new Date(Date.now() + 72 * 60 * 60 * 1000),
    });
    payment = null;
    settings.isCheckoutPaused.mockResolvedValue(false);
    adapter = new ManualCardPaymentAdapter();
    createPaymentSpy = jest.spyOn(adapter, 'createPayment');
    providerFactory = {
      getProvider: jest.fn((name: string) => {
        if (name !== 'manual_card') throw new Error(`unexpected provider ${name}`);
        return adapter;
      }),
    };
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => Promise<unknown>) =>
        callback(prisma),
    );
    prisma.payment.findUnique.mockImplementation(
      async ({ where, include }: { where: any; include?: any }) => {
        if (!payment) return null;
        if (where.id && where.id !== payment.id) return null;
        if (where.bookingId && where.bookingId !== payment.bookingId) return null;
        return include?.booking
          ? { ...payment, booking: { ...booking } }
          : { ...payment };
      },
    );
    prisma.payment.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        payment = {
          id: 'payment-1',
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        return { ...payment, booking: { ...booking } };
      },
    );
    prisma.payment.updateMany.mockImplementation(
      async ({ where, data }: { where: any; data: Record<string, unknown> }) => {
        if (!payment) return { count: 0 };
        if (where.id && where.id !== payment.id) return { count: 0 };
        if (where.status && where.status !== payment.status) return { count: 0 };
        Object.assign(payment, data);
        return { count: 1 };
      },
    );
    prisma.booking.findUnique.mockImplementation(async ({ where }: { where: any }) =>
      where.id === booking.id ? { ...booking } : null,
    );
    prisma.booking.updateMany.mockImplementation(
      async ({ where, data }: { where: any; data: Record<string, unknown> }) => {
        if (where.id && where.id !== booking.id) return { count: 0 };
        if (where.status && where.status !== booking.status) return { count: 0 };
        Object.assign(booking, data);
        return { count: 1 };
      },
    );
    ledgerPosting.postInTransaction.mockResolvedValue({});
    outbox.enqueue.mockResolvedValue({});
    service = new PaymentService(
      prisma as any,
      ledgerPosting as any,
      providerFactory as any,
      settings as any,
      audit as any,
      outbox as any,
      analytics as any,
      undefined,
    );
  });

  const seedSubmittedPayment = (overrides: Record<string, unknown> = {}) => {
    Object.assign(booking, { status: 'payment_submitted' });
    payment = {
      id: 'payment-1',
      bookingId: booking.id,
      type: 'class',
      amount: 1000,
      commission: 120,
      tutorShare: 880,
      status: 'pending',
      provider: 'manual_card',
      providerRef: 'manual_card_seed_1',
      trackingCode: 'TRACK-1',
      createdById: 'learner-1',
      idempotencyKey: 'manual-card:booking-1',
      updatedAt: new Date(),
      ...overrides,
    };
  };

  describe('learner submission', () => {
    it('creates a pending manual_card payment and moves the booking to payment_submitted', async () => {
      const result = await service.submitManualCardPayment({
        bookingId: booking.id,
        trackingCode: '  TRACK-123  ',
        actorId: 'learner-1',
      });

      expect(providerFactory.getProvider).toHaveBeenCalledWith('manual_card');
      expect(createPaymentSpy).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        provider: 'manual_card',
        status: 'pending',
        bookingId: booking.id,
        amount: 1000,
        commission: 120,
        tutorShare: 880,
        trackingCode: 'TRACK-123',
        createdById: 'learner-1',
        idempotencyKey: 'manual-card:booking-1',
      });
      expect(String(result?.providerRef)).toMatch(/^manual_card_/);
      expect(payment?.status).toBe('pending');
      expect(booking.status).toBe('payment_submitted');
      expect(prisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bookingId: booking.id,
            type: 'class',
            amount: 1000,
            commission: 120,
            tutorShare: 880,
            status: 'pending',
            provider: 'manual_card',
            trackingCode: 'TRACK-123',
            createdById: 'learner-1',
            idempotencyKey: 'manual-card:booking-1',
          }),
        }),
      );
      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
    });

    it('allows an empty tracking code', async () => {
      await service.submitManualCardPayment({
        bookingId: booking.id,
        trackingCode: '   ',
        actorId: 'learner-1',
      });
      expect(payment?.trackingCode).toBeNull();
    });

    it('is idempotent while the submitted payment is pending', async () => {
      const first = await service.submitManualCardPayment({
        bookingId: booking.id,
        actorId: 'learner-1',
      });
      const second = await service.submitManualCardPayment({
        bookingId: booking.id,
        trackingCode: 'SECOND',
        actorId: 'learner-1',
      });

      expect(second?.id).toBe(first?.id);
      expect(payment?.trackingCode).toBeNull();
      expect(createPaymentSpy).toHaveBeenCalledTimes(1);
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
      expect(booking.status).toBe('payment_submitted');
    });

    it('rejects submissions by anyone other than the learner', async () => {
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'tutor-1',
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(booking.status).toBe('confirmed');
    });

    it('rejects bookings outside the accepted state', async () => {
      Object.assign(booking, { status: 'pending' });
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'learner-1',
        }),
      ).rejects.toThrow();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(booking.status).toBe('pending');

      Object.assign(booking, { status: 'paid' });
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'learner-1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('respects the checkout pause setting', async () => {
      settings.isCheckoutPaused.mockResolvedValue(true);
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'learner-1',
        }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('rejects overlong tracking codes', async () => {
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          trackingCode: 'x'.repeat(256),
          actorId: 'learner-1',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('rejects existing non-manual pending or already settled payments', async () => {
      payment = {
        id: 'payment-old',
        bookingId: booking.id,
        status: 'pending',
        provider: 'fake',
      };
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'learner-1',
        }),
      ).rejects.toThrow('Another payment is already pending for this booking');
      expect(prisma.payment.create).not.toHaveBeenCalled();

      payment = {
        id: 'payment-old',
        bookingId: booking.id,
        status: 'held',
        provider: 'fake',
      };
      await expect(
        service.submitManualCardPayment({
          bookingId: booking.id,
          actorId: 'learner-1',
        }),
      ).rejects.toThrow('Payment already processed');
      expect(booking.status).toBe('confirmed');
    });

    it('reuses a cancelled payment row when the learner retries', async () => {
      const first = await service.submitManualCardPayment({
        bookingId: booking.id,
        trackingCode: 'FIRST',
        actorId: 'learner-1',
      });
      const oldRef = first?.providerRef;
      payment = {
        ...payment,
        status: 'cancelled',
      };
      Object.assign(booking, { status: 'confirmed' });

      const retried = await service.submitManualCardPayment({
        bookingId: booking.id,
        trackingCode: 'RETRY',
        actorId: 'learner-1',
      });

      expect(retried?.id).toBe(first?.id);
      expect(retried?.status).toBe('pending');
      expect(retried?.provider).toBe('manual_card');
      expect(retried?.trackingCode).toBe('RETRY');
      expect(retried?.providerRef).not.toBe(oldRef);
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
      expect(booking.status).toBe('payment_submitted');
    });
  });

  describe('finance confirmation', () => {
    it('confirms a pending manual_card payment, posts the 12% split ledger and notifies once', async () => {
      seedSubmittedPayment();

      const result = await service.confirmManualCardPayment(
        'payment-1',
        'finance-1',
        ['finance-admin'],
      );

      expect(result?.status).toBe('held');
      expect(payment?.status).toBe('held');
      expect(booking.status).toBe('paid');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        {
          idempotencyKey: 'payment-confirm:payment-1',
          referenceType: 'payment-confirm',
          referenceId: 'payment-1',
          entries: [
            {
              accountCode: 'provider_clearing',
              accountType: 'asset',
              debit: 1000,
              credit: 0,
            },
            {
              accountCode: 'tutor_pending:tutor-1',
              accountType: 'liability',
              userId: 'tutor-1',
              debit: 0,
              credit: 880,
            },
            {
              accountCode: 'platform_commission',
              accountType: 'revenue',
              debit: 0,
              credit: 120,
            },
          ],
        },
      );
      expect(outbox.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          template: 'payment-receipt',
          dedupeKey: 'payment-receipt:payment-1',
          userId: 'learner-1',
        }),
        expect.anything(),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'finance-1',
          action: 'finance.manual_card.confirm',
          targetType: 'payment',
          targetId: 'payment-1',
        }),
      );
      expect(analytics.track).toHaveBeenCalledWith('payment_verified', {
        eventKey: 'payment-verified:payment-1',
      });
      expect(outbox.kick).toHaveBeenCalledTimes(1);
    });

    it('is idempotent on double confirmation without duplicating ledger, mail or audit', async () => {
      seedSubmittedPayment();
      await service.confirmManualCardPayment('payment-1', 'finance-1', [
        'super-admin',
      ]);
      const second = await service.confirmManualCardPayment(
        'payment-1',
        'finance-1',
        ['super-admin'],
      );

      expect(second?.status).toBe('held');
      expect(booking.status).toBe('paid');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledTimes(1);
      expect(outbox.enqueue).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledTimes(1);
      expect(analytics.track).toHaveBeenCalledTimes(1);
      expect(outbox.kick).toHaveBeenCalledTimes(1);
    });

    it('returns an already released payment without side effects', async () => {
      seedSubmittedPayment({ status: 'released' });
      Object.assign(booking, { status: 'paid' });
      const result = await service.confirmManualCardPayment(
        'payment-1',
        'finance-1',
        ['finance-admin'],
      );
      expect(result?.status).toBe('released');
      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
      expect(outbox.kick).not.toHaveBeenCalled();
    });

    it('requires payouts:manage permission', async () => {
      seedSubmittedPayment();
      for (const roles of [[], ['user'], ['moderator'], ['support']]) {
        await expect(
          service.confirmManualCardPayment('payment-1', 'actor-1', roles),
        ).rejects.toThrow(ForbiddenException);
      }
      expect(payment?.status).toBe('pending');
      expect(booking.status).toBe('payment_submitted');
      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
    });

    it('rejects non-manual, non-pending, and wrong-booking-state confirmations', async () => {
      seedSubmittedPayment({ provider: 'fake' });
      await expect(
        service.confirmManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Only manual card payments can be confirmed here');

      seedSubmittedPayment({ status: 'cancelled' });
      await expect(
        service.confirmManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Only pending manual card payments can be confirmed');

      seedSubmittedPayment();
      Object.assign(booking, { status: 'confirmed' });
      await expect(
        service.confirmManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Booking is not awaiting payment confirmation');
      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
    });
  });

  describe('finance rejection', () => {
    it('cancels the pending payment, returns the booking to confirmed and audits once', async () => {
      seedSubmittedPayment();

      const result = await service.rejectManualCardPayment(
        'payment-1',
        'finance-1',
        ['finance-admin'],
        '  receipt not found  ',
      );

      expect(result?.status).toBe('cancelled');
      expect(payment?.status).toBe('cancelled');
      expect(booking.status).toBe('confirmed');
      expect(ledgerPosting.postInTransaction).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'finance-1',
          action: 'finance.manual_card.reject',
          targetType: 'payment',
          targetId: 'payment-1',
          details: JSON.stringify({ reason: 'receipt not found' }),
        }),
      );

      const second = await service.rejectManualCardPayment(
        'payment-1',
        'finance-1',
        ['finance-admin'],
      );
      expect(second?.status).toBe('cancelled');
      expect(audit.record).toHaveBeenCalledTimes(1);
    });

    it('requires payouts:manage permission', async () => {
      seedSubmittedPayment();
      await expect(
        service.rejectManualCardPayment('payment-1', 'actor-1', ['support']),
      ).rejects.toThrow(ForbiddenException);
      expect(payment?.status).toBe('pending');
      expect(booking.status).toBe('payment_submitted');
    });

    it('validates provider, payment status, booking status and reason length', async () => {
      seedSubmittedPayment();
      await expect(
        service.rejectManualCardPayment(
          'payment-1',
          'finance-1',
          ['finance-admin'],
          'x'.repeat(501),
        ),
      ).rejects.toThrow('Rejection reason is too long');

      seedSubmittedPayment({ provider: 'fake' });
      await expect(
        service.rejectManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Only manual card payments can be rejected here');

      seedSubmittedPayment({ status: 'held' });
      await expect(
        service.rejectManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Only pending manual card payments can be rejected');

      seedSubmittedPayment();
      Object.assign(booking, { status: 'confirmed' });
      await expect(
        service.rejectManualCardPayment('payment-1', 'finance-1', [
          'finance-admin',
        ]),
      ).rejects.toThrow('Booking is not awaiting payment confirmation');
    });
  });

  describe('existing release and refund flows on manual_card payments', () => {
    it('releases a held manual_card payment from tutor_pending to withdrawable', async () => {
      seedSubmittedPayment({ status: 'held' });
      Object.assign(booking, { status: 'paid' });

      const result = await service.releasePayment('payment-1', 'tutor-1');

      expect(result?.status).toBe('released');
      expect(payment?.status).toBe('released');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'payment-release:payment-1',
          referenceType: 'payment-release',
          referenceId: 'payment-1',
          entries: [
            expect.objectContaining({
              accountCode: 'tutor_pending:tutor-1',
              debit: 880,
              credit: 0,
            }),
            expect.objectContaining({
              accountCode: 'tutor_withdrawable:tutor-1',
              debit: 0,
              credit: 880,
            }),
          ],
        }),
      );
    });

    it('refunds a held manual_card payment, reverses the split ledger and cancels the booking', async () => {
      seedSubmittedPayment({ status: 'held' });
      Object.assign(booking, { status: 'paid' });

      const result = await service.refundPayment(
        'payment-1',
        1000,
        'learner-1',
      );

      expect(result?.status).toBe('refunded');
      expect(payment?.status).toBe('refunded');
      expect(booking.status).toBe('cancelled');
      expect(ledgerPosting.postInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'payment-refund:payment-1',
          referenceType: 'payment-refund',
          referenceId: 'payment-1',
          entries: [
            expect.objectContaining({
              accountCode: 'tutor_pending:tutor-1',
              debit: 880,
              credit: 0,
            }),
            expect.objectContaining({
              accountCode: 'platform_commission',
              debit: 120,
              credit: 0,
            }),
            expect.objectContaining({
              accountCode: 'provider_clearing',
              debit: 0,
              credit: 1000,
            }),
          ],
        }),
      );
    });
  });
});
