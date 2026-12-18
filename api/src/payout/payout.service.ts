import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { transitionPayoutRequest } from './payout-request.machine';
import { hasPermission } from '../auth/permissions';
import { OutboxService } from '../mail/outbox.service';
import { decryptField, encryptField } from '../security/field-encryption';
import { treatEmailAsVerified } from '../config/demo-flags';

@Injectable()
export class PayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerPosting: LedgerPostingService,
    @Optional() private readonly outbox?: OutboxService,
  ) {}

  /** Transaction-aware payout status email (outbox retries failures). */
  private async enqueuePayoutUpdate(
    tx: Prisma.TransactionClient,
    request: { id: string; userId: string; amount: number },
    status: string,
    detail: string,
  ) {
    if (!this.outbox) return;
    const user = await tx.user.findUnique({
      where: { id: request.userId },
      select: { email: true, name: true },
    });
    if (!user?.email) return;
    await this.outbox.enqueue(
      {
        template: 'payout-update',
        to: user.email,
        userId: request.userId,
        dedupeKey: `payout-update:${request.id}:${status}`,
        data: {
          recipientName: user.name,
          actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/transactions`,
          actionLabel: 'مشاهده تراکنش‌ها',
          status,
          detail,
          amountRials: request.amount,
          reference: request.id,
        },
      },
      tx,
    );
  }

  async reserve(
    userId: string,
    payoutAccountId: string,
    amount: number,
    idempotencyKey: string,
  ) {
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !idempotencyKey.trim()
    ) {
      throw new BadRequestException('Invalid payout reservation');
    }

    return this.prisma.$transaction(
      async (transaction) => {
        const user = await transaction.user.findUnique({
          where: { id: userId },
          select: {
            status: true,
            emailVerified: true,
            adultConfirmedAt: true,
            deletedAt: true,
          },
        });
        if (
          !user ||
          user.status !== 'active' ||
          user.deletedAt ||
          !treatEmailAsVerified(user.emailVerified) ||
          !user.adultConfirmedAt
        ) {
          throw new BadRequestException(
            'An active, verified account is required for payouts',
          );
        }

        const existing = await transaction.payoutRequest.findUnique({
          where: { idempotencyKey },
        });
        if (existing) {
          if (
            existing.userId !== userId ||
            existing.payoutAccountId !== payoutAccountId ||
            existing.amount !== amount
          ) {
            throw new BadRequestException(
              'Payout idempotency key was reused with different details',
            );
          }
          return existing;
        }
        const transition = transitionPayoutRequest('new', 'reserve', 'tutor');

        const payoutAccount = await transaction.payoutAccount.findFirst({
          where: { id: payoutAccountId, userId, status: 'active' },
        });
        if (!payoutAccount) {
          throw new BadRequestException('Payout account not found or inactive');
        }

        const withdrawableCode = `tutor_withdrawable:${userId}`;
        await transaction.$queryRaw`
          SELECT "id" FROM "LedgerAccount" WHERE "code" = ${withdrawableCode} FOR UPDATE
        `;
        const ledgerAccount = await transaction.ledgerAccount.findUnique({
          where: { code: withdrawableCode },
          select: { id: true },
        });
        if (!ledgerAccount) {
          throw new BadRequestException('No withdrawable balance is available');
        }

        const totals = await transaction.ledgerPosting.aggregate({
          where: { accountId: ledgerAccount.id },
          _sum: { debit: true, credit: true },
        });
        const available = (totals._sum.credit ?? 0) - (totals._sum.debit ?? 0);
        if (amount > available) {
          throw new BadRequestException('Payout exceeds withdrawable balance');
        }

        const request = await transaction.payoutRequest.create({
          data: {
            userId,
            payoutAccountId,
            amount,
            idempotencyKey,
            status: transition.state,
          },
        });
        await this.ledgerPosting.postInTransaction(transaction, {
          idempotencyKey: `payout-reservation:${idempotencyKey}`,
          referenceType: 'payout-reservation',
          referenceId: request.id,
          actorId: userId,
          entries: [
            {
              accountCode: withdrawableCode,
              accountType: 'liability',
              userId,
              debit: amount,
              credit: 0,
            },
            {
              accountCode: `payouts:${userId}`,
              accountType: 'liability',
              userId,
              debit: 0,
              credit: amount,
            },
          ],
        });
        return request;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  // Payout account management
  private decryptPayoutAccount<T extends { reference: string }>(account: T): T {
    return {
      ...account,
      reference: decryptField(account.reference),
    } as T;
  }

  private validateReference(reference: string): string {
    const value = reference?.trim();
    if (
      !value ||
      value.length < 4 ||
      value.length > 128 ||
      /[\0\r\n]/.test(value)
    ) {
      throw new BadRequestException(
        'Payout reference must be 4-128 characters without control characters',
      );
    }
    return value;
  }

  async createPayoutAccount(
    userId: string,
    data: {
      provider: string;
      reference: string; // IBAN or card number
      accountHolderName: string;
    },
  ) {
    const account = await this.prisma.payoutAccount.create({
      data: {
        userId,
        provider: data.provider,
        reference: encryptField(this.validateReference(data.reference)),
        status: 'pending_verification',
      },
    });
    return this.decryptPayoutAccount(account);
  }

  async getPayoutAccounts(userId: string) {
    const accounts = await this.prisma.payoutAccount.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return accounts.map((account) => this.decryptPayoutAccount(account));
  }

  async getPayoutRequestsForFinance(
    status: string | undefined,
    page: string | undefined,
    limit: string | undefined,
  ) {
    const skip = (parseInt(page ?? '1', 10) - 1) * parseInt(limit ?? '20', 10);
    const take = Math.min(parseInt(limit ?? '20', 10), 100);
    const where = status ? { status } : {};

    const [requests, total] = await Promise.all([
      this.prisma.payoutRequest.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
          payoutAccount: true,
        },
      }),
      this.prisma.payoutRequest.count({ where }),
    ]);

    return {
      data: requests.map((request) => ({
        ...request,
        payoutAccount: this.decryptPayoutAccount(request.payoutAccount),
      })),
      total,
      page: parseInt(page ?? '1', 10),
      limit: take,
      totalPages: Math.ceil(total / take),
    };
  }

  async verifyPayoutAccount(
    accountId: string,
    _actorId: string,
    roles: readonly string[],
  ) {
    const account = await this.prisma.payoutAccount.findUnique({
      where: { id: accountId },
    });
    if (!account) throw new NotFoundException('Payout account not found');
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException(
        'Finance permission is required to verify a payout account',
      );
    }
    const updated = await this.prisma.payoutAccount.update({
      where: { id: accountId },
      data: { status: 'active' },
    });
    return this.decryptPayoutAccount(updated);
  }

  // Finance payout processing
  async approvePayout(
    requestId: string,
    adminId: string,
    roles: readonly string[],
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException('Finance permission required');
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "PayoutRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE
      `;
      const request = await transaction.payoutRequest.findUnique({
        where: { id: requestId },
        include: { payoutAccount: true },
      });
      if (!request) throw new NotFoundException('Payout request not found');
      if (request.status !== 'pending') {
        throw new BadRequestException('Only pending payouts can be approved');
      }

      const transition = transitionPayoutRequest(
        'pending',
        'approve',
        'finance',
      );

      const updated = await transaction.payoutRequest.update({
        where: { id: requestId, status: 'pending' },
        data: { status: transition.state },
      });
      await this.enqueuePayoutUpdate(
        transaction,
        updated,
        'approved',
        'درخواست تسویه شما تأیید شد و برای پرداخت در صف قرار گرفت.',
      );

      return updated;
    });
    this.outbox?.kick();
    return result;
  }

  async rejectPayout(
    requestId: string,
    adminId: string,
    reason: string,
    roles: readonly string[],
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException('Finance permission required');
    }
    if (!reason.trim()) {
      throw new BadRequestException('Rejection reason is required');
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "PayoutRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE
      `;
      const request = await transaction.payoutRequest.findUnique({
        where: { id: requestId },
      });
      if (!request) throw new NotFoundException('Payout request not found');
      if (request.status !== 'pending') {
        throw new BadRequestException('Only pending payouts can be rejected');
      }

      const transition = transitionPayoutRequest(
        'pending',
        'reject',
        'finance',
      );

      const updated = await transaction.payoutRequest.update({
        where: { id: requestId, status: 'pending' },
        data: {
          status: transition.state,
          moderationReason: reason.trim(),
        },
      });

      // Return reserved balance
      const withdrawableCode = `tutor_withdrawable:${request.userId}`;
      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payout-rejection:${request.id}`,
        referenceType: 'payout-rejection',
        referenceId: request.id,
        actorId: adminId,
        entries: [
          {
            accountCode: `payouts:${request.userId}`,
            accountType: 'liability',
            userId: request.userId,
            debit: request.amount,
            credit: 0,
          },
          {
            accountCode: withdrawableCode,
            accountType: 'liability',
            userId: request.userId,
            debit: 0,
            credit: request.amount,
          },
        ],
      });

      await this.enqueuePayoutUpdate(
        transaction,
        updated,
        'rejected',
        `درخواست تسویه شما رد شد. دلیل: ${reason.trim()}`,
      );
      return updated;
    });
    this.outbox?.kick();
    return result;
  }

  async startPayoutProcessing(
    requestId: string,
    adminId: string,
    roles: readonly string[],
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException('Finance permission required');
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "PayoutRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE
      `;
      const request = await transaction.payoutRequest.findUnique({
        where: { id: requestId },
      });
      if (!request) throw new NotFoundException('Payout request not found');
      if (request.status !== 'approved') {
        throw new BadRequestException('Only approved payouts can be started');
      }

      const transition = transitionPayoutRequest(
        'approved',
        'start',
        'finance',
      );

      const updated = await transaction.payoutRequest.update({
        where: { id: requestId, status: 'approved' },
        data: { status: transition.state },
      });

      return updated;
    });
  }

  async completePayout(
    requestId: string,
    adminId: string,
    providerRef: string,
    roles: readonly string[],
  ) {
    if (!hasPermission(roles, 'payouts:manage')) {
      throw new ForbiddenException('Finance permission required');
    }
    if (!providerRef.trim()) {
      throw new BadRequestException('Provider reference is required');
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "PayoutRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE
      `;
      const request = await transaction.payoutRequest.findUnique({
        where: { id: requestId },
      });
      if (!request) throw new NotFoundException('Payout request not found');
      if (request.status !== 'processing') {
        throw new BadRequestException(
          'Only processing payouts can be completed',
        );
      }

      const transition = transitionPayoutRequest(
        'processing',
        'pay',
        'finance',
      );

      const updated = await transaction.payoutRequest.update({
        where: { id: requestId, status: 'processing' },
        data: {
          status: transition.state,
          providerRef,
        },
      });

      // Move from payouts liability to paid out
      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payout-complete:${request.id}`,
        referenceType: 'payout-complete',
        referenceId: request.id,
        actorId: adminId,
        entries: [
          {
            accountCode: `payouts:${request.userId}`,
            accountType: 'liability',
            userId: request.userId,
            debit: request.amount,
            credit: 0,
          },
          {
            accountCode: `payouts_paid:${request.userId}`,
            accountType: 'liability',
            userId: request.userId,
            debit: 0,
            credit: request.amount,
          },
        ],
      });

      await this.enqueuePayoutUpdate(
        transaction,
        updated,
        'paid',
        'درخواست تسویه شما پرداخت شد.',
      );

      return updated;
    });
    this.outbox?.kick();
    return result;
  }

  async cancelPayout(
    requestId: string,
    actorId: string,
    roles: readonly string[],
  ) {
    const request = await this.prisma.payoutRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Payout request not found');

    const isOwner = request.userId === actorId;
    const isFinance = hasPermission(roles, 'payouts:manage');
    if (!isOwner && !isFinance) {
      throw new ForbiddenException('Not authorized to cancel this payout');
    }
    if (!['pending', 'approved'].includes(request.status)) {
      throw new BadRequestException(
        'Only pending or approved payouts can be cancelled',
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const transition = transitionPayoutRequest(
        request.status as any,
        'cancel',
        isFinance ? 'finance' : 'tutor',
      );

      const updated = await transaction.payoutRequest.update({
        where: { id: requestId, status: request.status },
        data: { status: transition.state },
      });

      // Return reserved balance
      const withdrawableCode = `tutor_withdrawable:${request.userId}`;
      await this.ledgerPosting.postInTransaction(transaction, {
        idempotencyKey: `payout-cancel:${request.id}`,
        referenceType: 'payout-cancel',
        referenceId: request.id,
        actorId,
        entries: [
          {
            accountCode: `payouts:${request.userId}`,
            accountType: 'liability',
            userId: request.userId,
            debit: request.amount,
            credit: 0,
          },
          {
            accountCode: withdrawableCode,
            accountType: 'liability',
            userId: request.userId,
            debit: 0,
            credit: request.amount,
          },
        ],
      });

      return updated;
    });
  }

  // Reconciliation
  async getReconciliationReport(date: Date) {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const [payments, payouts, refunds, ledgerEntries] = await Promise.all([
      this.prisma.payment.findMany({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
        include: { booking: true },
      }),
      this.prisma.payoutRequest.findMany({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
        include: { payoutAccount: true },
      }),
      this.prisma.payment.findMany({
        where: {
          status: 'refunded',
          updatedAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
      this.prisma.ledgerPosting.findMany({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
        include: { transaction: true, account: true },
      }),
    ]);

    const gross = payments
      .filter((p) => p.status === 'held' || p.status === 'released')
      .reduce((sum, p) => sum + p.amount, 0);
    const commissions = payments
      .filter((p) => p.status === 'held' || p.status === 'released')
      .reduce((sum, p) => sum + p.commission, 0);
    const tutorShares = payments
      .filter((p) => p.status === 'held' || p.status === 'released')
      .reduce((sum, p) => sum + p.tutorShare, 0);
    const providerFees = payments
      .filter((p) => p.status === 'held' || p.status === 'released')
      .reduce((sum, p) => sum + (p.gatewayFee ?? 0), 0);
    const refundsTotal = refunds.reduce((sum, r) => sum + r.amount, 0);
    const payoutsTotal = payouts
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + p.amount, 0);
    const decryptedPayouts = payouts.map((payout) => ({
      ...payout,
      payoutAccount: this.decryptPayoutAccount(payout.payoutAccount),
    }));

    return {
      date,
      gross,
      commissions,
      tutorShares,
      providerFees,
      refunds: refundsTotal,
      payouts: payoutsTotal,
      net: gross - commissions - providerFees - refundsTotal,
      paymentCount: payments.length,
      payoutCount: payouts.length,
      refundCount: refunds.length,
      details: { payments, payouts: decryptedPayouts, refunds },
    };
  }

  // Balance queries
  async getTutorBalances(userId: string) {
    const codes = [
      `tutor_pending:${userId}`,
      `tutor_withdrawable:${userId}`,
      `payouts:${userId}`,
      `payouts_paid:${userId}`,
    ];

    const balances = await Promise.all(
      codes.map((code) => this.ledgerPosting.getBalance(code)),
    );

    return {
      pending: balances[0]?.net ?? 0,
      withdrawable: balances[1]?.net ?? 0,
      reservedForPayout: balances[2]?.net ?? 0,
      paidOut: balances[3]?.net ?? 0,
    };
  }
}
