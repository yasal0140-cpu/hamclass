import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { retrySerializable } from '../prisma/retry-serializable';
import { SettingsService } from '../settings/settings.service';
import { AuditService } from '../audit/audit.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { OpsEventsService } from '../observability/ops-events.service';
import { safeOperationalError } from '../observability/sanitize';
import { hasPermission } from '../auth/permissions';
import { transitionPaymentAttempt } from './payment-attempt.machine';
import { PaymentProviderFactory } from './payment-provider.factory';
import {
  BookingTransitionError,
  bookingStateFromStatus,
  bookingStatusFromState,
  transitionBooking,
} from '../booking/booking.machine';
import { transitionResourceOrder } from '../resource/resource-order.machine';
import { OutboxService } from '../mail/outbox.service';
import type { MailTemplateData, MailTemplateName } from '../mail/mail.types';

export type FakePaymentScenario =
  | 'success'
  | 'cancel'
  | 'failure'
  | 'delayed'
  | 'duplicate'
  | 'refund'
  | 'payout';

type PaymentCallbackInput = {
  provider: string;
  providerRef: string;
  eventType: string;
  idempotencyKey: string;
  payloadHash: string;
};

@Injectable()
export default class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerPosting: LedgerPostingService,
    private providerFactory: PaymentProviderFactory,
    @Optional() private settings?: SettingsService,
    @Optional() private audit?: AuditService,
    @Optional() private outbox?: OutboxService,
    @Optional() private analytics?: AnalyticsService,
    @Optional() private ops?: OpsEventsService,
  ) {}

  /** Transaction-aware domain email; silently skips users without an email. */
  private async enqueueMail(
    tx: Prisma.TransactionClient,
    options: {
      userId: string;
      template: MailTemplateName;
      dedupeKey: string;
      data: MailTemplateData;
    },
  ) {
    if (!this.outbox) return;
    const user = await tx.user.findUnique({
      where: { id: options.userId },
      select: { email: true, name: true },
    });
    if (!user?.email) return;
    await this.outbox.enqueue(
      {
        template: options.template,
        to: user.email,
        userId: options.userId,
        dedupeKey: options.dedupeKey,
        data: { ...options.data, recipientName: user.name },
      },
      tx,
    );
  }

  private snapshotValue(
    snapshot: unknown,
    key: string,
  ): string | undefined {
    if (!snapshot || typeof snapshot !== 'object') return undefined;
    const value = (snapshot as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : undefined;
  }

  async createPayment(data: {
    bookingId?: string;
    resourceOrderId?: string;
    type: 'class' | 'resource';
    /** Optional client-declared amounts. They are only accepted when they
     * exactly match the server-resolved booking/order amounts. */
    amount?: number;
    commission?: number;
    tutorShare?: number;
    provider: string;
    actorId?: string;
    idempotencyKey?: string;
    callbackUrl?: string;
    description?: string;
    mobile?: string;
    email?: string;
  }) {
    if (await this.settings?.isCheckoutPaused()) {
      throw new ServiceUnavailableException(
        'New payments are temporarily paused by the platform',
      );
    }
    const provider = this.providerFactory.getProvider(data.provider);

    // READ COMMITTED is sufficient: the target booking/order is locked FOR
    // UPDATE and unique bookingId/resourceOrderId/idempotency keys reject
    // duplicates. Serializable only added false-positive aborts under
    // concurrent checkout. The provider call stays inside this transaction, so
    // this operation is intentionally not retried automatically.
    return this.prisma.$transaction(async (transaction) => {
        // Resolve the immutable amount split server-side only.
        let amount: number;
        let commission: number;
        let tutorShare: number;
        if (data.type === 'class') {
          if (!data.bookingId) {
            throw new BadRequestException('Class payments require a booking');
          }
          await transaction.$queryRaw`
            SELECT "id" FROM "Booking" WHERE "id" = ${data.bookingId}::uuid FOR UPDATE
          `;
          const booking = await transaction.booking.findUnique({
            where: { id: data.bookingId },
          });
          if (!booking) throw new NotFoundException('Booking not found');
          if (data.actorId && data.actorId !== booking.learnerId) {
            throw new BadRequestException('Only the learner can start payment');
          }
          amount = booking.priceTotal;
          commission = booking.commission;
          tutorShare = booking.tutorShare;
        } else if (data.type === 'resource') {
          if (!data.resourceOrderId) {
            throw new BadRequestException('Resource payments require an order');
          }
          await transaction.$queryRaw`
            SELECT "id" FROM "ResourceOrder" WHERE "id" = ${data.resourceOrderId}::uuid FOR UPDATE
          `;
          const order = await transaction.resourceOrder.findUnique({
            where: { id: data.resourceOrderId },
          });
          if (!order) throw new NotFoundException('Resource order not found');
          if (order.status !== 'pending') {
            throw new BadRequestException('Resource order is not payable');
          }
          if (data.actorId && data.actorId !== order.buyerId) {
            throw new BadRequestException('Only the buyer can start payment');
          }
          // Re-check listing status/owner/stock/price immediately before payment.
          const listing = await transaction.resource.findUnique({
            where: { id: order.resourceId },
            select: { price: true, status: true, stock: true, deletedAt: true, sellerId: true },
          });
          if (!listing || listing.deletedAt) {
            throw new BadRequestException('Listing is no longer available');
          }
          if (listing.status !== 'published') {
            throw new BadRequestException('Listing changed before payment');
          }
          if (listing.price !== order.price) {
            throw new BadRequestException('Listing price changed before payment');
          }
          if (listing.stock !== null && listing.stock <= 0) {
            throw new BadRequestException('Listing is sold out');
          }
          amount = order.price;
          commission = order.commission || Math.round(amount * 0.12);
          tutorShare = order.sellerShare || amount - commission;
        } else {
          throw new BadRequestException('Unknown payment type');
        }
        if (
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          !Number.isSafeInteger(commission) ||
          commission < 0 ||
          !Number.isSafeInteger(tutorShare) ||
          tutorShare < 0 ||
          amount !== commission + tutorShare
        ) {
          throw new BadRequestException('Invalid payment amount split');
        }
        if (
          (data.amount !== undefined && data.amount !== amount) ||
          (data.commission !== undefined && data.commission !== commission) ||
          (data.tutorShare !== undefined && data.tutorShare !== tutorShare)
        ) {
          throw new BadRequestException(
            'Payment amounts are calculated server-side and do not match',
          );
        }

        if (data.idempotencyKey) {
          const existing = await transaction.payment.findUnique({
            where: { idempotencyKey: data.idempotencyKey },
            include: { booking: true },
          });
          if (existing) {
            if (
              existing.bookingId !== data.bookingId ||
              existing.resourceOrderId !== data.resourceOrderId ||
              existing.type !== data.type ||
              existing.amount !== amount ||
              existing.commission !== commission ||
              existing.tutorShare !== tutorShare ||
              existing.provider !== data.provider ||
              existing.createdById !== data.actorId
            ) {
              throw new BadRequestException(
                'Payment idempotency key was reused with different details',
              );
            }
            return existing;
          }
        }

        if (data.bookingId) {
          const booking = await transaction.booking.findUnique({
            where: { id: data.bookingId },
          });
          if (!booking) throw new NotFoundException('Booking not found');
          const transition = this.transitionBooking(
            bookingStateFromStatus(booking.status),
            'payment_pending',
            data.actorId ? 'learner' : 'system',
          );
          if (!transition.idempotent) {
            const changed = await transaction.booking.updateMany({
              where: { id: booking.id, status: booking.status },
              data: { status: bookingStatusFromState(transition.state) },
            });
            if (changed.count !== 1) {
              throw new BadRequestException(
                'Booking state changed during payment',
              );
            }
          }
        }

        // Create payment with provider
        let providerResult;
        try {
          providerResult = await provider.createPayment({
            amount,
            currency: 'IRR',
            orderId:
              data.bookingId ?? data.resourceOrderId ?? `payment_${Date.now()}`,
            description: data.description ?? `Payment for ${data.type}`,
            callbackUrl: data.callbackUrl ?? this.getDefaultCallbackUrl(),
            mobile: data.mobile,
            email: data.email,
          });
        } catch (error) {
          let retryable = false;
          try {
            retryable = Boolean(provider.normalizeError(error).retryable);
          } catch {
            retryable = false;
          }
          await this.ops?.record({
            name: 'payment_provider_error',
            outcome: retryable ? 'retryable' : 'permanent',
            severity: 'error',
            details: safeOperationalError(error),
          });
          throw error;
        }

        const initialTransition = transitionPaymentAttempt(
          'new',
          'start',
          data.actorId ? 'buyer' : 'system',
        );
        return transaction.payment.create({
          data: {
            bookingId: data.bookingId,
            resourceOrderId: data.resourceOrderId,
            type: data.type,
            amount,
            commission,
            tutorShare,
            status: initialTransition.state,
            provider: data.provider,
            providerRef: providerResult.providerRef,
            createdById: data.actorId,
            idempotencyKey: data.idempotencyKey,
            payloadHash: createHash('sha256')
              .update(JSON.stringify(providerResult.rawResponse))
              .digest('hex'),
          },
          include: {
            booking: {
              include: {
                learner: { select: { id: true, name: true, email: true } },
                tutor: { select: { id: true, name: true, email: true } },
                ad: true,
              },
            },
          },
        });
    });
  }

  private getDefaultCallbackUrl(): string {
    return `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/api/v1/payments/webhook`;
  }

  /**
   * Learner declares a manual card-to-card transfer for an accepted booking.
   * The booking moves to PAYMENT_SUBMITTED and waits for finance review; the
   * payment row is reused on retry after a rejection instead of duplicating
   * (Payment.bookingId is unique).
   */
  async submitManualCardPayment(data: {
    bookingId: string;
    trackingCode?: string;
    actorId: string;
  }) {
    if (await this.settings?.isCheckoutPaused()) {
      throw new ServiceUnavailableException(
        'New payments are temporarily paused by the platform',
      );
    }
    if (!data.bookingId) {
      throw new BadRequestException('Class payments require a booking');
    }
    const rawTrackingCode = data.trackingCode?.trim();
    if (rawTrackingCode && rawTrackingCode.length > 255) {
      throw new BadRequestException('Tracking code is too long');
    }
    const trackingCode = rawTrackingCode || null;
    const provider = this.providerFactory.getProvider('manual_card');

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${data.bookingId}::uuid FOR UPDATE
      `;
      const booking = await transaction.booking.findUnique({
        where: { id: data.bookingId },
      });
      if (!booking) throw new NotFoundException('Booking not found');
      if (booking.learnerId !== data.actorId) {
        throw new ForbiddenException('Only the learner can submit payment');
      }
      const existing = await transaction.payment.findUnique({
        where: { bookingId: booking.id },
      });
      const currentState = bookingStateFromStatus(booking.status);
      if (currentState === 'PAYMENT_SUBMITTED') {
        if (
          existing &&
          existing.provider === 'manual_card' &&
          existing.status === 'pending'
        ) {
          return existing;
        }
        throw new BadRequestException('Booking payment is already submitted');
      }
      if (currentState !== 'ACCEPTED') {
        // Produce the state-machine error for any non-accepted booking.
        this.transitionBooking(currentState, 'submit_payment', 'learner');
        throw new BadRequestException('Booking is not awaiting payment');
      }
      if (existing) {
        if (
          existing.status === 'pending' &&
          existing.provider !== 'manual_card'
        ) {
          throw new BadRequestException(
            'Another payment is already pending for this booking',
          );
        }
        if (!['pending', 'cancelled', 'failed'].includes(existing.status)) {
          throw new BadRequestException('Payment already processed');
        }
      }
      const amount = booking.priceTotal;
      if (
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(booking.commission) ||
        booking.commission < 0 ||
        !Number.isSafeInteger(booking.tutorShare) ||
        booking.tutorShare < 0 ||
        amount !== booking.commission + booking.tutorShare
      ) {
        throw new BadRequestException('Invalid payment amount split');
      }

      const providerResult = await provider.createPayment({
        amount,
        currency: 'IRR',
        orderId: booking.id,
        description: `Manual card payment for booking ${booking.id}`,
        callbackUrl: this.getDefaultCallbackUrl(),
      });
      const payloadHash = createHash('sha256')
        .update(JSON.stringify(providerResult.rawResponse))
        .digest('hex');
      const transition = this.transitionBooking(
        currentState,
        'submit_payment',
        'learner',
      );
      const bookingChanged = await transaction.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: bookingStatusFromState(transition.state) },
      });
      if (bookingChanged.count !== 1) {
        throw new BadRequestException('Booking state changed during payment');
      }

      if (existing) {
        const changed = await transaction.payment.updateMany({
          where: { id: existing.id, status: existing.status },
          data: {
            provider: 'manual_card',
            providerRef: providerResult.providerRef,
            trackingCode,
            status: 'pending',
            createdById: data.actorId,
            gatewayFee: null,
            payloadHash,
            updatedAt: new Date(),
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException(
            'Payment state changed during submission',
          );
        }
        return transaction.payment.findUnique({
          where: { id: existing.id },
          include: { booking: true },
        });
      }
      return transaction.payment.create({
        data: {
          bookingId: booking.id,
          type: 'class',
          amount,
          commission: booking.commission,
          tutorShare: booking.tutorShare,
          status: 'pending',
          provider: 'manual_card',
          providerRef: providerResult.providerRef,
          trackingCode,
          createdById: data.actorId,
          idempotencyKey: `manual-card:${booking.id}`,
          payloadHash,
        },
        include: { booking: true },
      });
    });
  }

  /**
   * Finance confirms a declared card-to-card transfer: the booking becomes
   * PAID, the payment becomes held, and the same 12% commission / tutor share
   * ledger posting as online confirmation is recorded exactly once.
   */
  async confirmManualCardPayment(
    paymentId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException(
        'Only finance can confirm manual card payments',
      );
    }
    const outcome = await this.withLockedPayment(
      paymentId,
      'manual_card',
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: paymentId },
          include: { booking: true },
        });
        if (!payment) throw new NotFoundException('Payment not found');
        if (payment.provider !== 'manual_card') {
          throw new BadRequestException(
            'Only manual card payments can be confirmed here',
          );
        }
        if (payment.status === 'held' || payment.status === 'released') {
          return { payment, changed: false };
        }
        if (payment.status !== 'pending') {
          throw new BadRequestException(
            'Only pending manual card payments can be confirmed',
          );
        }
        if (!payment.booking) {
          throw new BadRequestException(
            'Manual card payment is not associated with a class booking',
          );
        }
        await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${payment.booking.id}::uuid FOR UPDATE
        `;
        const booking = await transaction.booking.findUnique({
          where: { id: payment.booking.id },
        });
        if (!booking) throw new NotFoundException('Booking not found');
        const bookingState = bookingStateFromStatus(booking.status);
        if (bookingState !== 'PAYMENT_SUBMITTED') {
          throw new BadRequestException(
            'Booking is not awaiting payment confirmation',
          );
        }
        const bookingTransition = this.transitionBooking(
          bookingState,
          'pay',
          'finance',
        );
        const bookingChanged = await transaction.booking.updateMany({
          where: { id: booking.id, status: booking.status },
          data: { status: bookingStatusFromState(bookingTransition.state) },
        });
        if (bookingChanged.count !== 1) {
          throw new BadRequestException(
            'Booking state changed during payment',
          );
        }
        const changed = await transaction.payment.updateMany({
          where: { id: paymentId, status: 'pending' },
          data: { status: 'held', updatedAt: new Date() },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Payment is no longer pending');
        }
        await this.ledgerPosting.postInTransaction(transaction, {
          idempotencyKey: `payment-confirm:${payment.id}`,
          referenceType: 'payment-confirm',
          referenceId: payment.id,
          entries: [
            {
              accountCode: 'provider_clearing',
              accountType: 'asset',
              debit: payment.amount,
              credit: 0,
            },
            {
              accountCode: `tutor_pending:${booking.tutorId}`,
              accountType: 'liability',
              userId: booking.tutorId,
              debit: 0,
              credit: payment.tutorShare,
            },
            {
              accountCode: 'platform_commission',
              accountType: 'revenue',
              debit: 0,
              credit: payment.commission,
            },
          ].filter((entry) => entry.debit > 0 || entry.credit > 0),
        });
        await this.enqueueMail(transaction, {
          userId: booking.learnerId,
          template: 'payment-receipt',
          dedupeKey: `payment-receipt:${payment.id}`,
          data: {
            actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/my-classes`,
            actionLabel: 'مشاهده کلاس',
            courseTitle: this.snapshotValue(booking.adSnapshot, 'courseTitle'),
            startTime: booking.startTime,
            endTime: booking.endTime,
            amountRials: payment.amount,
            reference: payment.id,
            status: 'held',
          },
        });
        return {
          payment: await transaction.payment.findUnique({
            where: { id: paymentId },
          }),
          changed: true,
        };
      },
    );
    if (outcome.changed) {
      if (actorId) {
        await this.audit?.record({
          actorId,
          action: 'finance.manual_card.confirm',
          targetType: 'payment',
          targetId: paymentId,
        });
      }
      await this.analytics?.track('payment_verified', {
        eventKey: `payment-verified:${paymentId}`,
      });
      this.outbox?.kick();
    }
    return outcome.payment;
  }

  /**
   * Finance rejects a declared card-to-card transfer: the pending payment is
   * cancelled and the booking returns to confirmed so the learner can retry.
   */
  async rejectManualCardPayment(
    paymentId: string,
    actorId: string,
    roles: readonly string[] = [],
    reason?: string,
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException(
        'Only finance can reject manual card payments',
      );
    }
    const trimmedReason = reason?.trim();
    if (trimmedReason && trimmedReason.length > 500) {
      throw new BadRequestException('Rejection reason is too long');
    }
    const outcome = await this.withLockedPayment(
      paymentId,
      'manual_card',
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: paymentId },
          include: { booking: true },
        });
        if (!payment) throw new NotFoundException('Payment not found');
        if (payment.provider !== 'manual_card') {
          throw new BadRequestException(
            'Only manual card payments can be rejected here',
          );
        }
        if (payment.status === 'cancelled') {
          return { payment, changed: false };
        }
        if (payment.status !== 'pending') {
          throw new BadRequestException(
            'Only pending manual card payments can be rejected',
          );
        }
        if (!payment.booking) {
          throw new BadRequestException(
            'Manual card payment is not associated with a class booking',
          );
        }
        await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${payment.booking.id}::uuid FOR UPDATE
        `;
        const booking = await transaction.booking.findUnique({
          where: { id: payment.booking.id },
        });
        if (!booking) throw new NotFoundException('Booking not found');
        const bookingState = bookingStateFromStatus(booking.status);
        if (bookingState !== 'PAYMENT_SUBMITTED') {
          throw new BadRequestException(
            'Booking is not awaiting payment confirmation',
          );
        }
        const bookingTransition = this.transitionBooking(
          bookingState,
          'reject_payment',
          'finance',
        );
        const bookingChanged = await transaction.booking.updateMany({
          where: { id: booking.id, status: booking.status },
          data: { status: bookingStatusFromState(bookingTransition.state) },
        });
        if (bookingChanged.count !== 1) {
          throw new BadRequestException(
            'Booking state changed during payment',
          );
        }
        const transition = transitionPaymentAttempt(
          'pending',
          'cancel',
          'system',
        );
        const changed = await transaction.payment.updateMany({
          where: { id: paymentId, status: 'pending' },
          data: { status: transition.state, updatedAt: new Date() },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Payment is no longer pending');
        }
        return {
          payment: await transaction.payment.findUnique({
            where: { id: paymentId },
          }),
          changed: true,
        };
      },
    );
    if (outcome.changed && actorId) {
      await this.audit?.record({
        actorId,
        action: 'finance.manual_card.reject',
        targetType: 'payment',
        targetId: paymentId,
        details: trimmedReason
          ? JSON.stringify({ reason: trimmedReason })
          : undefined,
      });
    }
    return outcome.payment;
  }

  async findById(
    paymentId: string,
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true, username: true } },
            tutor: { select: { id: true, name: true, username: true } },
            ad: true,
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    this.assertPaymentAccess(payment, actorId, roles);

    return payment;
  }

  async findByBooking(
    bookingId: string,
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { learnerId: true, tutorId: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (
      actorId !== undefined &&
      booking.learnerId !== actorId &&
      booking.tutorId !== actorId &&
      !hasPermission(roles, 'payments:read')
    ) {
      throw new ForbiddenException('You are not a participant in this booking');
    }
    return this.prisma.payment.findUnique({
      where: { bookingId },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true, username: true } },
            tutor: { select: { id: true, name: true, username: true } },
            ad: true,
          },
        },
      },
    });
  }

  /** User-facing transaction history: own payments plus own ledger lines. */
  async listMyPayments(userId: string) {
    const ownedOrders = await this.prisma.resourceOrder.findMany({
      where: {
        OR: [{ buyerId: userId }, { resource: { sellerId: userId } }],
      },
      select: { id: true },
    });
    const orderIds = ownedOrders.map((order) => order.id);
    const payments = await this.prisma.payment.findMany({
      where: {
        OR: [
          { createdById: userId },
          { booking: { learnerId: userId } },
          { booking: { tutorId: userId } },
          ...(orderIds.length
            ? [{ resourceOrderId: { in: orderIds } }]
            : []),
        ],
      },
      include: {
        booking: {
          include: {
            ad: { select: { id: true, courseTitle: true } },
            learner: { select: { id: true, name: true, username: true } },
            tutor: { select: { id: true, name: true, username: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const orders = orderIds.length
      ? await this.prisma.resourceOrder.findMany({
          where: { id: { in: orderIds } },
          include: {
            resource: { select: { id: true, title: true, course: true } },
            buyer: { select: { id: true, name: true, username: true } },
          },
        })
      : [];
    const orderById = new Map(orders.map((order) => [order.id, order]));
    const ledgerAccounts = await this.prisma.ledgerAccount.findMany({
      where: { userId },
      include: {
        entries: {
          include: {
            transaction: {
              select: {
                idempotencyKey: true,
                referenceType: true,
                referenceId: true,
                createdAt: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    const ledger = ledgerAccounts
      .flatMap((account) =>
        account.entries.map((entry) => ({
          id: entry.id,
          accountCode: account.code,
          accountType: account.type,
          debit: entry.debit,
          credit: entry.credit,
          createdAt: entry.createdAt,
          referenceType: entry.transaction.referenceType,
          referenceId: entry.transaction.referenceId,
          idempotencyKey: entry.transaction.idempotencyKey,
        })),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return {
      payments: payments.map((payment) => {
        const order = payment.resourceOrderId
          ? orderById.get(payment.resourceOrderId)
          : undefined;
        return {
          id: payment.id,
          type: payment.type,
          amount: payment.amount,
          commission: payment.commission,
          tutorShare: payment.tutorShare,
          status: payment.status,
          provider: payment.provider,
          createdAt: payment.createdAt,
          updatedAt: payment.updatedAt,
          bookingId: payment.bookingId,
          booking: payment.booking
            ? {
                id: payment.booking.id,
                status: payment.booking.status,
                startTime: payment.booking.startTime,
                endTime: payment.booking.endTime,
                ad: payment.booking.ad,
                learner: payment.booking.learner,
                tutor: payment.booking.tutor,
              }
            : null,
          resourceOrder: order
            ? {
                id: order.id,
                status: order.status,
                price: order.price,
                resource: order.resource,
                buyer: order.buyer,
              }
            : null,
        };
      }),
      ledger,
    };
  }

  async confirmPayment(
    paymentId: string,
    providerRef: string,
    gatewayFee?: number,
    callback?: PaymentCallbackInput,
    actorId?: string,
  ) {
    if (
      typeof providerRef !== 'string' ||
      !providerRef.trim() ||
      providerRef.length > 255
    ) {
      throw new BadRequestException('Provider reference is required');
    }
    // Provider fees are trusted only when they arrive with an authenticated
    // callback. A browser-relayed confirmation cannot invent a fee.
    const trustedGatewayFee = callback ? gatewayFee : undefined;
    const result = await this.withLockedPayment(paymentId, 'confirm', async (transaction) => {
      const payment = await transaction.payment.findUnique({
        where: { id: paymentId },
        include: { booking: true },
      });
      if (!payment) {
        throw new NotFoundException('Payment not found');
      }
      if (
        actorId !== undefined &&
        payment.createdById !== actorId &&
        payment.booking?.learnerId !== actorId
      ) {
        throw new ForbiddenException('Only the payment owner can confirm it');
      }
      // A checkout confirmation is a relay of a provider result for the demo
      // provider only. It must reference the provider reference issued when
      // the payment was created; otherwise anyone who owns a pending payment
      // could settle it with an arbitrary string. Real providers settle only
      // through the shared-secret webhook.
      if (actorId !== undefined && !callback) {
        if (payment.provider !== 'fake') {
          throw new BadRequestException(
            'This payment can only be confirmed by its provider webhook',
          );
        }
        if (payment.providerRef && payment.providerRef !== providerRef) {
          throw new BadRequestException(
            'Provider reference does not match this payment',
          );
        }
      }
      if (!payment.booking && !payment.resourceOrderId) {
        throw new BadRequestException(
          'Payment is not associated with a class booking',
        );
      }
      if (callback) {
        const existingCallback = await transaction.paymentCallback.findUnique({
          where: { idempotencyKey: callback.idempotencyKey },
        });
        if (
          existingCallback &&
          existingCallback.payloadHash !== callback.payloadHash
        ) {
          throw new BadRequestException(
            'Callback idempotency key was reused with a different payload',
          );
        }
        if (existingCallback?.status === 'processed') {
          return payment;
        }
        if (!existingCallback) {
          await transaction.paymentCallback.create({
            data: {
              paymentId: payment.id,
              provider: callback.provider,
              providerRef: callback.providerRef,
              eventType: callback.eventType,
              idempotencyKey: callback.idempotencyKey,
              payloadHash: callback.payloadHash,
              status: 'processing',
            },
          });
        }
      }
      if (
        ['held', 'released'].includes(payment.status) &&
        payment.providerRef === providerRef
      ) {
        await this.markCallbackProcessed(transaction, callback);
        return payment;
      }
      if (payment.resourceOrderId) {
        return this.confirmResourceOrderInTransaction(
          transaction,
          payment,
          providerRef,
          callback,
        );
      }
      if (payment.status !== 'pending') {
        throw new BadRequestException('Payment already processed');
      }
      if (!payment.booking) {
        throw new BadRequestException(
          'Payment is not associated with a class booking',
        );
      }
      const transition = transitionPaymentAttempt(
        'pending',
        'pay',
        // A buyer-triggered confirm (no provider callback) still executes the
        // pay transition as `system`: the buyer only relays the provider result
        // for their own payment (ownership is asserted above). Mapping it to a
        // `buyer` actor would make every user-driven confirm a 500 because the
        // state machine only lets provider/system settle a payment.
        callback ? 'provider' : 'system',
      );
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${payment.booking.id}::uuid FOR UPDATE
      `;
      let bookingState = bookingStateFromStatus(payment.booking.status);
      if (bookingState === 'ACCEPTED') {
        const pendingTransition = this.transitionBooking(
          bookingState,
          'payment_pending',
          'system',
        );
        const pendingChanged = await transaction.booking.updateMany({
          where: {
            id: payment.booking.id,
            status: payment.booking.status,
          },
          data: { status: bookingStatusFromState(pendingTransition.state) },
        });
        if (pendingChanged.count !== 1) {
          throw new BadRequestException('Booking state changed during payment');
        }
        bookingState = pendingTransition.state;
      }
      const bookingTransition = this.transitionBooking(
        bookingState,
        'pay',
        // Same rationale as the payment machine transition above: a
        // buyer-relayed confirm lets the system settle the booking; only a
        // provider callback acts as the provider itself.
        callback ? 'provider' : 'system',
      );
      const bookingChanged = await transaction.booking.updateMany({
        where: {
          id: payment.booking.id,
          status: bookingStatusFromState(bookingState),
        },
        data: { status: bookingStatusFromState(bookingTransition.state) },
      });
      if (bookingChanged.count !== 1) {
        throw new BadRequestException('Booking state changed during payment');
      }

      const changed = await transaction.payment.updateMany({
        where: { id: paymentId, status: 'pending' },
        data: {
          status: transition.state,
          providerRef,
          gatewayFee: trustedGatewayFee,
          payloadHash: callback?.payloadHash,
          updatedAt: new Date(),
        },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Payment is no longer pending');
      }

      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payment-confirm:${payment.id}`,
        referenceType: 'payment-confirm',
        referenceId: payment.id,
        entries: [
          {
            accountCode: 'provider_clearing',
            accountType: 'asset',
            debit: payment.amount,
            credit: 0,
          },
          {
            accountCode: `tutor_pending:${payment.booking.tutorId}`,
            accountType: 'liability',
            userId: payment.booking.tutorId,
            debit: 0,
            credit: payment.tutorShare,
          },
          {
            accountCode: 'platform_commission',
            accountType: 'revenue',
            debit: 0,
            credit: payment.commission,
          },
        ].filter((entry) => entry.debit > 0 || entry.credit > 0),
      });
      if (trustedGatewayFee && trustedGatewayFee > 0) {
        await this.ledgerPosting.postInTransaction(transaction, {
          idempotencyKey: `provider-fee:${payment.id}`,
          referenceType: 'provider-fee',
          referenceId: payment.id,
          entries: [
            {
              accountCode: 'provider_costs',
              accountType: 'expense',
              debit: trustedGatewayFee,
              credit: 0,
            },
            {
              accountCode: 'provider_clearing',
              accountType: 'asset',
              debit: 0,
              credit: trustedGatewayFee,
            },
          ],
        });
      }

      await this.markCallbackProcessed(transaction, callback);
      if (payment.booking) {
        await this.enqueueMail(transaction, {
          userId: payment.booking.learnerId,
          template: 'payment-receipt',
          dedupeKey: `payment-receipt:${payment.id}`,
          data: {
            actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/my-classes`,
            actionLabel: 'مشاهده کلاس',
            courseTitle: this.snapshotValue(
              payment.booking.adSnapshot,
              'courseTitle',
            ),
            startTime: payment.booking.startTime,
            endTime: payment.booking.endTime,
            amountRials: payment.amount,
            reference: payment.id,
            status: 'held',
          },
        });
      }
      return transaction.payment.findUnique({ where: { id: paymentId } });
    });
    if (result?.resourceOrderId) {
      await this.analytics?.track('resource_payment_verified', {
        eventKey: `resource-payment-verified:${paymentId}`,
      });
    } else {
      await this.analytics?.track('payment_verified', {
        eventKey: `payment-verified:${paymentId}`,
      });
    }
    this.outbox?.kick();
    return result;
  }

  async releasePayment(
    paymentId: string,
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    const result = await this.withLockedPayment(paymentId, 'release', async (transaction) => {
      const payment = await transaction.payment.findUnique({
        where: { id: paymentId },
        include: { booking: true },
      });
      if (!payment) {
        throw new NotFoundException('Payment not found');
      }
      if (payment.resourceOrderId) {
        return this.releaseResourcePaymentInTransaction(
          transaction,
          payment,
          actorId,
        );
      }
      if (!payment.booking) {
        throw new BadRequestException(
          'Payment is not associated with a class booking',
        );
      }
      const actor =
        actorId === undefined
          ? 'system'
          : actorId === payment.booking.tutorId
            ? 'tutor'
            : hasPermission(roles, 'payouts:manage')
              ? 'finance'
              : 'system';
      if (actorId !== undefined && actor === 'system') {
        throw new BadRequestException(
          'Only the tutor or finance can release this payment',
        );
      }
      if (payment.status === 'released') {
        transitionPaymentAttempt('released', 'release', actor);
        return payment;
      }
      if (payment.status !== 'held') {
        throw new BadRequestException('Payment is not in held status');
      }
      const transition = transitionPaymentAttempt('held', 'release', actor);

      const changed = await transaction.payment.updateMany({
        where: { id: paymentId, status: 'held' },
        data: { status: transition.state, updatedAt: new Date() },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Payment is no longer held');
      }
      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payment-release:${payment.id}`,
        referenceType: 'payment-release',
        referenceId: payment.id,
        entries: [
          {
            accountCode: `tutor_pending:${payment.booking.tutorId}`,
            accountType: 'liability',
            userId: payment.booking.tutorId,
            debit: payment.tutorShare,
            credit: 0,
          },
          {
            accountCode: `tutor_withdrawable:${payment.booking.tutorId}`,
            accountType: 'liability',
            userId: payment.booking.tutorId,
            debit: 0,
            credit: payment.tutorShare,
          },
        ],
      });
      await this.enqueueMail(transaction, {
        userId: payment.booking.tutorId,
        template: 'payment-release',
        dedupeKey: `payment-release:${payment.id}`,
        data: {
          actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/transactions`,
          actionLabel: 'مشاهده تراکنش‌ها',
          courseTitle: this.snapshotValue(
            payment.booking.adSnapshot,
            'courseTitle',
          ),
          amountRials: payment.tutorShare,
          reference: payment.id,
          status: 'released',
        },
      });
      return transaction.payment.findUnique({ where: { id: paymentId } });
    });
    if (actorId) {
      await this.audit?.record({
        actorId,
        action: 'finance.release',
        targetType: 'payment',
        targetId: paymentId,
      });
    }
    if (!result?.resourceOrderId) {
      await this.analytics?.track('booking_released', {
        eventKey: `payment-released:${paymentId}`,
      });
    }
    this.outbox?.kick();
    return result;
  }

  async autoReleaseHeldPayments(hours: number = 48) {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const payments = await this.prisma.payment.findMany({
      where: {
        status: 'held',
        updatedAt: { lt: cutoff },
      },
      include: { booking: true },
    });

    let released = 0;
    for (const payment of payments) {
      // Skip if there's a dispute on the booking
      if (payment.booking?.status === 'disputed') {
        continue;
      }

      try {
        await this.releasePayment(payment.id);
        released++;
      } catch (error) {
        // The release failure itself is recorded by withLockedPayment; keep
        // processing the remaining payments and log only sanitized text.
        this.logger.warn(
          `Auto-release failed: ${safeOperationalError(error)}`,
        );
      }
    }

    return { checked: payments.length, released };
  }

  async refundPayment(
    paymentId: string,
    refundAmount: number,
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    const result = await this.withLockedPayment(paymentId, 'refund', async (transaction) => {
      const payment = await transaction.payment.findUnique({
        where: { id: paymentId },
        include: { booking: true },
      });
      if (!payment) {
        throw new NotFoundException('Payment not found');
      }
      if (payment.resourceOrderId) {
        return this.refundResourcePaymentInTransaction(
          transaction,
          payment,
          refundAmount,
          actorId,
          roles,
        );
      }
      if (!payment.booking) {
        throw new BadRequestException(
          'Payment is not associated with a class booking',
        );
      }
      const actor =
        actorId === undefined
          ? 'system'
          : actorId === payment.booking.learnerId
            ? 'buyer'
            : hasPermission(roles, 'payouts:manage')
              ? 'finance'
              : 'system';
      if (actorId !== undefined && actor === 'system') {
        throw new BadRequestException(
          'Only the learner or finance can refund this payment',
        );
      }
      if (payment.status === 'refunded') {
        transitionPaymentAttempt('refunded', 'refund', actor);
        return payment;
      }
      if (payment.status !== 'held') {
        throw new BadRequestException('Only held payments can be refunded');
      }
      if (
        !Number.isSafeInteger(refundAmount) ||
        refundAmount <= 0 ||
        refundAmount > payment.amount
      ) {
        throw new BadRequestException(
          'Refund amount is outside the payment amount',
        );
      }
      if (actor === 'buyer') {
        const start = payment.booking.startTime?.getTime();
        if (!start || start <= Date.now()) {
          throw new BadRequestException(
            'The class has already started; open a dispute instead of a direct refund',
          );
        }
        if (start - Date.now() < 24 * 60 * 60 * 1000) {
          const maxRefund = Math.round(payment.amount * 0.5);
          if (refundAmount > maxRefund) {
            throw new BadRequestException(
              `Late cancellation refund cannot exceed ${maxRefund} rials`,
            );
          }
        }
      }
      const transition = transitionPaymentAttempt('held', 'refund', actor);

      const changed = await transaction.payment.updateMany({
        where: { id: paymentId, status: 'held' },
        data: { status: transition.state, updatedAt: new Date() },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Payment is no longer held');
      }

      const tutorRefund = Math.floor(
        (refundAmount * payment.tutorShare) / payment.amount,
      );
      const commissionRefund = refundAmount - tutorRefund;
      const refundEntries = [];
      if (tutorRefund > 0) {
        refundEntries.push({
          accountCode: `tutor_pending:${payment.booking.tutorId}`,
          accountType: 'liability',
          userId: payment.booking.tutorId,
          debit: tutorRefund,
          credit: 0,
        });
      }
      if (commissionRefund > 0) {
        refundEntries.push({
          accountCode: 'platform_commission',
          accountType: 'revenue',
          debit: commissionRefund,
          credit: 0,
        });
      }
      refundEntries.push({
        accountCode: 'provider_clearing',
        accountType: 'asset',
        debit: 0,
        credit: refundAmount,
      });
      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payment-refund:${payment.id}`,
        referenceType: 'payment-refund',
        referenceId: payment.id,
        entries: refundEntries,
      });
      const bookingTransition = this.transitionBooking(
        bookingStateFromStatus(payment.booking.status),
        'cancel',
        'system',
      );
      const bookingChanged = await transaction.booking.updateMany({
        where: {
          id: payment.booking.id,
          status: payment.booking.status,
        },
        data: { status: bookingStatusFromState(bookingTransition.state) },
      });
      if (bookingChanged.count !== 1) {
        throw new BadRequestException('Booking state changed during refund');
      }
      return transaction.payment.findUnique({ where: { id: paymentId } });
    });
    if (actorId) {
      await this.audit?.record({
        actorId,
        action: 'finance.refund',
        targetType: 'payment',
        targetId: paymentId,
        details: JSON.stringify({ refundAmount }),
      });
    }
    return result;
  }

  async simulatePayment(
    paymentId: string,
    scenario: FakePaymentScenario,
    actorId?: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.provider !== 'fake') {
      throw new BadRequestException('Only fake payments can be simulated');
    }
    this.assertPaymentAccess(payment, actorId);

    const providerRef = payment.providerRef ?? `fake_${payment.id}`;
    switch (scenario) {
      case 'success':
        return this.confirmPayment(
          paymentId,
          providerRef,
          undefined,
          undefined,
          actorId,
        );
      case 'duplicate':
        await this.confirmPayment(
          paymentId,
          providerRef,
          undefined,
          undefined,
          actorId,
        );
        return this.confirmPayment(
          paymentId,
          providerRef,
          undefined,
          undefined,
          actorId,
        );
      case 'delayed':
        if (payment.status !== 'pending') {
          throw new BadRequestException('Only pending payments can be delayed');
        }
        return this.prisma.payment.update({
          where: { id: paymentId },
          data: { providerRef },
        });
      case 'cancel':
        return this.failFakePayment(paymentId, payment, 'cancelled');
      case 'failure':
        return this.failFakePayment(paymentId, payment, 'failed');
      case 'refund':
        if (payment.status === 'pending') {
          await this.confirmPayment(
            paymentId,
            providerRef,
            undefined,
            undefined,
            actorId,
          );
        }
        return this.refundPayment(paymentId, payment.amount, actorId);
      case 'payout':
        if (payment.status === 'pending') {
          await this.confirmPayment(
            paymentId,
            providerRef,
            undefined,
            undefined,
            actorId,
          );
        }
        return this.releasePayment(paymentId, actorId);
      default:
        throw new BadRequestException('Unknown fake payment scenario');
    }
  }

  private async failFakePayment(
    paymentId: string,
    payment: { status: string },
    status: 'failed' | 'cancelled',
  ) {
    if (payment.status === status) {
      transitionPaymentAttempt(
        status,
        status === 'cancelled' ? 'cancel' : 'fail',
        'system',
      );
      return payment;
    }
    if (payment.status !== 'pending') {
      throw new BadRequestException('Only pending payments can fail or cancel');
    }
    const transition = transitionPaymentAttempt(
      'pending',
      status === 'cancelled' ? 'cancel' : 'fail',
      'system',
    );
    return this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: transition.state },
    });
  }

  async handleWebhook(
    provider: string,
    providerRef: string,
    status: string,
    gatewayFee?: number,
    callbackIdempotencyKey?: string,
  ) {
    const payment = await this.prisma.payment.findFirst({
      where: { provider, providerRef },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException(
        'Payment not found for this provider reference',
      );
    }

    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ provider, providerRef, status, gatewayFee }))
      .digest('hex');
    const callback: PaymentCallbackInput = {
      provider,
      providerRef,
      eventType: status,
      idempotencyKey:
        callbackIdempotencyKey ??
        `callback:${provider}:${providerRef}:${status.toLowerCase()}`,
      payloadHash,
    };

    if (status === 'success' || status === 'completed' || status === 'paid') {
      return this.confirmPayment(payment.id, providerRef, gatewayFee, callback);
    } else if (status === 'failed' || status === 'cancelled') {
      return this.withLockedPayment(payment.id, 'callback', async (transaction) => {
        const current = await transaction.payment.findUnique({
          where: { id: payment.id },
        });
        if (!current) {
          throw new NotFoundException('Payment not found');
        }
        const existingCallback = await transaction.paymentCallback.findUnique({
          where: { idempotencyKey: callback.idempotencyKey },
        });
        if (
          existingCallback &&
          existingCallback.payloadHash !== callback.payloadHash
        ) {
          throw new BadRequestException(
            'Callback idempotency key was reused with a different payload',
          );
        }
        if (existingCallback?.status === 'processed') {
          return current;
        }
        if (!existingCallback) {
          await transaction.paymentCallback.create({
            data: {
              paymentId: payment.id,
              provider,
              providerRef,
              eventType: status,
              idempotencyKey: callback.idempotencyKey,
              payloadHash,
              status: 'processing',
            },
          });
        }
        if (current.status !== status && current.status !== 'pending') {
          throw new BadRequestException('Payment already processed');
        }
        if (current.status === 'pending') {
          const transition = transitionPaymentAttempt(
            'pending',
            status === 'cancelled' ? 'cancel' : 'fail',
            'provider',
          );
          await transaction.payment.updateMany({
            where: { id: payment.id, status: 'pending' },
            data: {
              status: transition.state,
              payloadHash,
              updatedAt: new Date(),
            },
          });
        }
        await this.markCallbackProcessed(transaction, callback);
        return transaction.payment.findUnique({ where: { id: payment.id } });
      });
    }

    throw new BadRequestException(`Unknown payment status: ${status}`);
  }

  /**
   * Resource checkout (phase 12 item 5): on verified payment, in ONE database
   * transaction — re-check the listing, atomically decrement stock, transition
   * the order to paid, post the double-entry ledger entries, create the
   * entitlement, and record the audit event.
   */
  private async confirmResourceOrderInTransaction(
    transaction: Prisma.TransactionClient,
    payment: {
      id: string;
      resourceOrderId: string | null;
      amount: number;
      commission: number;
      tutorShare: number;
    },
    providerRef: string,
    callback?: PaymentCallbackInput,
  ) {
    await transaction.$queryRaw`
      SELECT "id" FROM "ResourceOrder" WHERE "id" = ${payment.resourceOrderId!}::uuid FOR UPDATE
    `;
    const order = await transaction.resourceOrder.findUnique({
      where: { id: payment.resourceOrderId! },
    });
    if (!order) {
      throw new NotFoundException('Resource order not found');
    }
    if (order.status !== 'pending') {
      throw new BadRequestException('Resource order is not payable');
    }

    // Re-check listing status/owner/stock/price immediately before payment.
    const listing = await transaction.resource.findUnique({
      where: { id: order.resourceId },
      select: {
        price: true,
        status: true,
        stock: true,
        deletedAt: true,
        sellerId: true,
      },
    });
    if (!listing || listing.deletedAt) {
      throw new BadRequestException('Listing is no longer available');
    }
    if (listing.status !== 'published') {
      throw new BadRequestException('Listing changed before payment');
    }
    if (order.buyerId === listing.sellerId) {
      throw new BadRequestException('Invalid order');
    }
    if (listing.price !== order.price) {
      throw new BadRequestException('Listing price changed before payment');
    }

    // Atomic stock decrement: only one buyer can take the last unit.
    if (listing.stock !== null) {
      const reserved = await transaction.resource.updateMany({
        where: { id: order.resourceId, stock: { gt: 0 } },
        data: { stock: { decrement: 1 } },
      });
      if (reserved.count !== 1) {
        throw new BadRequestException('Listing is sold out');
      }
      const after = await transaction.resource.findUnique({
        where: { id: order.resourceId },
        select: { stock: true, status: true },
      });
      if ((after?.stock ?? 0) === 0 && after?.status === 'published') {
        await transaction.resource.updateMany({
          where: { id: order.resourceId, status: 'published' },
          data: { status: 'sold_out' },
        });
      }
    }

    const orderTransition = transitionResourceOrder(
      'pending',
      'pay',
      callback ? 'provider' : 'system',
    );
    const orderChanged = await transaction.resourceOrder.updateMany({
      where: { id: order.id, status: 'pending' },
      data: {
        status: orderTransition.state,
        paidAt: new Date(),
        paymentId: payment.id,
      },
    });
    if (orderChanged.count !== 1) {
      throw new BadRequestException('Resource order changed during payment');
    }

    const changed = await transaction.payment.updateMany({
      where: { id: payment.id, status: 'pending' },
      data: {
        status: 'held',
        providerRef,
        payloadHash: callback?.payloadHash,
        updatedAt: new Date(),
      },
    });
    if (changed.count !== 1) {
      throw new BadRequestException('Payment is no longer pending');
    }

    // Double-entry, append-only ledger via the existing posting service.
    await this.ledgerPosting.postInTransaction(transaction, {
      idempotencyKey: `payment-confirm:${payment.id}`,
      referenceType: 'payment-confirm',
      referenceId: payment.id,
      entries: [
        {
          accountCode: 'provider_clearing',
          accountType: 'asset',
          debit: payment.amount,
          credit: 0,
        },
        {
          accountCode: `seller_pending:${listing.sellerId}`,
          accountType: 'liability',
          userId: listing.sellerId,
          debit: 0,
          credit: order.sellerShare,
        },
        {
          accountCode: 'platform_commission',
          accountType: 'revenue',
          debit: 0,
          credit: payment.commission,
        },
      ].filter((entry) => entry.debit > 0 || entry.credit > 0),
    });

    const entitlement = await transaction.entitlement.upsert({
      where: { orderId: order.id },
      update: {},
      create: {
        orderId: order.id,
        buyerId: order.buyerId,
        status: 'active',
        idempotencyKey: `entitlement:${order.id}`,
      },
    });
    await transaction.auditLog.create({
      data: {
        userId: order.buyerId,
        action: 'resource.entitlement.created',
        targetType: 'entitlement',
        targetId: entitlement.id,
        details: `orderId=${order.id} resource=${order.resourceId}`,
      },
    });

    await this.enqueueMail(transaction, {
      userId: order.buyerId,
      template: 'resource-delivery',
      dedupeKey: `resource-delivery:${order.id}`,
      data: {
        actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/purchases`,
        actionLabel: 'دریافت فایل‌ها',
        resourceTitle:
          this.snapshotValue(order.resourceSnapshot, 'title') || 'منبع خریداری‌شده',
        amountRials: order.price,
        reference: order.id,
        status: 'paid',
      },
    });

    await this.markCallbackProcessed(transaction, callback);
    return transaction.payment.findUnique({ where: { id: payment.id } });
  }

  /**
   * Releases the seller's pending share for a digital resource order.
   * Participants (buyer or seller) or the system may release; the ledger move
   * happens exactly once.
   */
  private async releaseResourcePaymentInTransaction(
    transaction: Prisma.TransactionClient,
    payment: { id: string; resourceOrderId: string | null; status: string; tutorShare: number },
    actorId?: string,
  ) {
    const order = await transaction.resourceOrder.findUnique({
      where: { id: payment.resourceOrderId! },
    });
    if (!order) {
      throw new NotFoundException('Resource order not found');
    }
    if (!['paid', 'completed'].includes(order.status)) {
      throw new BadRequestException('Resource order is not releasable');
    }
    const listing = await transaction.resource.findUnique({
      where: { id: order.resourceId },
      select: { sellerId: true },
    });
    if (!listing) {
      throw new NotFoundException('Resource not found');
    }
    const isParticipant =
      actorId === order.buyerId || actorId === listing.sellerId;
    if (actorId !== undefined && !isParticipant) {
      throw new ForbiddenException(
        'Only a participant can release this resource payment',
      );
    }
    if (payment.status === 'released') {
      transitionPaymentAttempt(
        'released',
        'release',
        isParticipant ? 'seller' : 'system',
      );
      return payment;
    }
    if (payment.status !== 'held') {
      throw new BadRequestException('Payment is not in held status');
    }
    const transition = transitionPaymentAttempt(
      'held',
      'release',
      isParticipant ? 'seller' : 'system',
    );
    const changed = await transaction.payment.updateMany({
      where: { id: payment.id, status: 'held' },
      data: { status: transition.state, updatedAt: new Date() },
    });
    if (changed.count !== 1) {
      throw new BadRequestException('Payment is no longer held');
    }
    await this.ledgerPosting.postInTransaction(transaction, {
      idempotencyKey: `payment-release:${payment.id}`,
      referenceType: 'payment-release',
      referenceId: payment.id,
      entries: [
        {
          accountCode: `seller_pending:${listing.sellerId}`,
          accountType: 'liability',
          userId: listing.sellerId,
          debit: payment.tutorShare,
          credit: 0,
        },
        {
          accountCode: `seller_withdrawable:${listing.sellerId}`,
          accountType: 'liability',
          userId: listing.sellerId,
          debit: 0,
          credit: payment.tutorShare,
        },
      ],
    });
    await this.enqueueMail(transaction, {
      userId: listing.sellerId,
      template: 'payment-release',
      dedupeKey: `resource-payment-release:${payment.id}`,
      data: {
        actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/transactions`,
        actionLabel: 'مشاهده تراکنش‌ها',
        resourceTitle:
          this.snapshotValue(order.resourceSnapshot, 'title') || 'فروش منبع',
        amountRials: payment.tutorShare,
        reference: payment.id,
        status: 'released',
      },
    });
    return transaction.payment.findUnique({ where: { id: payment.id } });
  }

  /**
   * Refunds a digital resource order: reversal entries (never edits), the
   * order is cancelled, the entitlement is revoked, and limited stock is
   * restored. Evidence (order, ledger, payments) is retained.
   */
  private async refundResourcePaymentInTransaction(
    transaction: Prisma.TransactionClient,
    payment: {
      id: string;
      resourceOrderId: string | null;
      status: string;
      amount: number;
      commission: number;
      tutorShare: number;
    },
    refundAmount: number,
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    const order = await transaction.resourceOrder.findUnique({
      where: { id: payment.resourceOrderId! },
    });
    if (!order) {
      throw new NotFoundException('Resource order not found');
    }
    const listing = await transaction.resource.findUnique({
      where: { id: order.resourceId },
      select: { sellerId: true, stock: true, status: true },
    });
    if (!listing) {
      throw new NotFoundException('Resource not found');
    }
    const isBuyer = actorId === order.buyerId;
    const isFinanceAdmin = hasPermission(roles, 'payouts:manage');
    if (actorId !== undefined && !isBuyer && !isFinanceAdmin) {
      throw new ForbiddenException(
        'Only the buyer or a finance admin can refund this order',
      );
    }
    if (payment.status === 'refunded') {
      transitionPaymentAttempt(
        'refunded',
        'refund',
        isFinanceAdmin ? 'finance' : 'buyer',
      );
      return payment;
    }
    if (payment.status !== 'held') {
      throw new BadRequestException('Only held payments can be refunded');
    }
    if (
      !Number.isSafeInteger(refundAmount) ||
      refundAmount <= 0 ||
      refundAmount > payment.amount
    ) {
      throw new BadRequestException(
        'Refund amount is outside the payment amount',
      );
    }
    if (!['paid', 'completed'].includes(order.status)) {
      throw new BadRequestException('Only paid resource orders can be refunded');
    }
    const transition = transitionPaymentAttempt(
      'held',
      'refund',
      isFinanceAdmin ? 'finance' : 'buyer',
    );
    const changed = await transaction.payment.updateMany({
      where: { id: payment.id, status: 'held' },
      data: { status: transition.state, updatedAt: new Date() },
    });
    if (changed.count !== 1) {
      throw new BadRequestException('Payment is no longer held');
    }

    // Reversal entries: append-only, proportional to the refunded amount.
    const sellerDebit = Math.floor(
      (refundAmount * order.sellerShare) / payment.amount,
    );
    const commissionDebit = refundAmount - sellerDebit;
    const reversalEntries = [];
    if (sellerDebit > 0) {
      reversalEntries.push({
        accountCode: `seller_pending:${listing.sellerId}`,
        accountType: 'liability',
        userId: listing.sellerId,
        debit: sellerDebit,
        credit: 0,
      });
    }
    if (commissionDebit > 0) {
      reversalEntries.push({
        accountCode: 'platform_commission',
        accountType: 'revenue',
        debit: commissionDebit,
        credit: 0,
      });
    }
    reversalEntries.push({
      accountCode: 'provider_clearing',
      accountType: 'asset',
      debit: 0,
      credit: refundAmount,
    });
    await this.ledgerPosting.postInTransaction(transaction, {
      idempotencyKey: `payment-refund:${payment.id}`,
      referenceType: 'payment-refund',
      referenceId: payment.id,
      entries: reversalEntries,
    });

    const orderTransition = transitionResourceOrder('paid', 'refund', 'system');
    const orderChanged = await transaction.resourceOrder.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: orderTransition.state },
    });
    if (orderChanged.count !== 1) {
      throw new BadRequestException('Resource order changed during refund');
    }

    const revoked = await transaction.entitlement.updateMany({
      where: { orderId: order.id, status: 'active' },
      data: {
        status: 'revoked',
        revokedAt: new Date(),
        revokedReason: 'refund',
      },
    });
    if (revoked.count > 0) {
      await transaction.auditLog.create({
        data: {
          userId: actorId ?? order.buyerId,
          action: 'resource.entitlement.revoked',
          targetType: 'entitlement',
          targetId: order.id,
          details: `reason=refund refundedAmount=${refundAmount}`,
        },
      });
    }

    // Restore limited stock and bring the listing back from sold out.
    if (listing.stock !== null) {
      await transaction.resource.updateMany({
        where: { id: order.resourceId },
        data: { stock: { increment: 1 } },
      });
      if (listing.status === 'sold_out') {
        await transaction.resource.updateMany({
          where: { id: order.resourceId, status: 'sold_out' },
          data: { status: 'published' },
        });
      }
    }

    return transaction.payment.findUnique({ where: { id: payment.id } });
  }

  private async withLockedPayment<T>(
    paymentId: string,
    operationName:
      | 'confirm'
      | 'release'
      | 'refund'
      | 'callback'
      | 'manual_card',
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      // READ COMMITTED is sufficient: the payment row is locked FOR UPDATE and
      // each transition is guarded by status checks, idempotency keys, unique
      // callback keys, and the append-only ledger. Serializable caused
      // false-positive P2034 aborts under concurrent callbacks.
      return await retrySerializable(() =>
        this.prisma.$transaction(async (transaction) => {
          await transaction.$queryRaw`
            SELECT "id" FROM "Payment" WHERE "id" = ${paymentId}::uuid FOR UPDATE
          `;
          return operation(transaction);
        }),
      );
    } catch (error) {
      // Expected 4xx validation/authorization failures are user outcomes, not
      // operational incidents; only unexpected/5xx failures are recorded.
      const status = (error as { getStatus?: () => number })?.getStatus?.();
      if (
        (operationName === 'release' || operationName === 'refund') &&
        (status === undefined || status >= 500)
      ) {
        await this.ops?.record({
          name:
            operationName === 'release'
              ? 'payment_release_failed'
              : 'payment_refund_failed',
          outcome: 'failure',
          severity: 'error',
          details: safeOperationalError(error),
        });
      }
      throw error;
    }
  }

  private async markCallbackProcessed(
    transaction: Prisma.TransactionClient,
    callback?: PaymentCallbackInput,
  ) {
    if (callback) {
      await transaction.paymentCallback.update({
        where: { idempotencyKey: callback.idempotencyKey },
        data: { status: 'processed', processedAt: new Date() },
      });
    }
  }

  private assertPaymentAccess(
    payment: {
      createdById: string | null;
      booking?: { learnerId: string; tutorId: string } | null;
    },
    actorId?: string,
    roles: readonly string[] = [],
  ) {
    if (
      actorId !== undefined &&
      payment.createdById !== actorId &&
      payment.booking?.learnerId !== actorId &&
      payment.booking?.tutorId !== actorId &&
      !hasPermission(roles, 'payments:read')
    ) {
      throw new ForbiddenException('You do not have access to this payment');
    }
  }

  private transitionBooking(
    state: ReturnType<typeof bookingStateFromStatus>,
    event: Parameters<typeof transitionBooking>[1],
    actor: Parameters<typeof transitionBooking>[2],
  ) {
    try {
      return transitionBooking(state, event, actor);
    } catch (error) {
      if (error instanceof BookingTransitionError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
