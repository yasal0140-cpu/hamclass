import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { transitionPayoutRequest } from './payout-request.machine';

@Injectable()
export class PayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerPosting: LedgerPostingService,
  ) {}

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
          !user.emailVerified ||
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
}
