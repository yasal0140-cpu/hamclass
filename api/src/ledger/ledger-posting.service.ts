import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type LedgerLine = {
  accountCode: string;
  accountType: string;
  userId?: string;
  debit: number;
  credit: number;
};

export type LedgerPostingInput = {
  idempotencyKey: string;
  referenceType: string;
  referenceId?: string;
  actorId?: string;
  entries: LedgerLine[];
};

@Injectable()
export class LedgerPostingService {
  constructor(private readonly prisma: PrismaService) {}

  async post(input: LedgerPostingInput) {
    this.validate(input);
    return this.prisma.$transaction(
      (transaction) => this.postInTransaction(transaction, input),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async reverse(
    original: LedgerPostingInput,
    idempotencyKey: string,
    actorId?: string,
  ) {
    return this.post({
      idempotencyKey,
      referenceType: 'reversal',
      referenceId: original.referenceId,
      actorId,
      entries: original.entries.map((entry) => ({
        ...entry,
        debit: entry.credit,
        credit: entry.debit,
      })),
    });
  }

  async postInTransaction(
    transaction: Prisma.TransactionClient,
    input: LedgerPostingInput,
  ) {
    this.validate(input);
    const existing = await transaction.ledgerTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { entries: true },
    });
    if (existing) {
      return existing;
    }

    const ledgerTransaction = await transaction.ledgerTransaction.create({
      data: {
        idempotencyKey: input.idempotencyKey,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        actorId: input.actorId,
      },
    });
    const entries = [];

    for (const line of input.entries) {
      // Accounts are append-only metadata and usually already exist. Read first
      // so a posting does not rewrite hot shared accounts on every transaction.
      let accountId = (
        await transaction.ledgerAccount.findUnique({
          where: { code: line.accountCode },
          select: { id: true },
        })
      )?.id;
      if (!accountId) {
        // Prisma's upsert is INSERT-then-SELECT, which races on first use.
        // An atomic insert returns the winning row even for concurrent callers.
        const created = await transaction.$queryRaw<Array<{ id: string }>>`
          INSERT INTO "LedgerAccount" ("id", "code", "type", "userId", "createdAt")
          VALUES (
            gen_random_uuid(),
            ${line.accountCode},
            ${line.accountType},
            ${line.userId ?? null}::uuid,
            now()
          )
          ON CONFLICT ("code") DO UPDATE SET "code" = EXCLUDED."code"
          RETURNING "id"
        `;
        accountId = created[0]?.id;
      }
      if (!accountId) {
        throw new BadRequestException('Ledger account could not be created');
      }
      entries.push(
        await transaction.ledgerPosting.create({
          data: {
            transactionId: ledgerTransaction.id,
            accountId,
            debit: line.debit,
            credit: line.credit,
          },
        }),
      );
    }

    return { ...ledgerTransaction, entries };
  }

  async getBalance(accountCode: string) {
    const account = await this.prisma.ledgerAccount.findUnique({
      where: { code: accountCode },
      select: { id: true },
    });
    if (!account) {
      return { accountCode, debits: 0, credits: 0, net: 0 };
    }
    const balance = await this.prisma.ledgerPosting.aggregate({
      where: { accountId: account.id },
      _sum: { debit: true, credit: true },
    });
    const debits = balance._sum.debit ?? 0;
    const credits = balance._sum.credit ?? 0;
    return { accountCode, debits, credits, net: debits - credits };
  }

  private validate(input: LedgerPostingInput) {
    if (!input.idempotencyKey.trim() || input.entries.length < 2) {
      throw new BadRequestException(
        'Ledger postings need an idempotency key and at least two lines',
      );
    }

    let debits = 0;
    let credits = 0;
    for (const entry of input.entries) {
      if (
        !entry.accountCode.trim() ||
        !entry.accountType.trim() ||
        !Number.isSafeInteger(entry.debit) ||
        !Number.isSafeInteger(entry.credit) ||
        entry.debit < 0 ||
        entry.credit < 0 ||
        (entry.debit === 0) === (entry.credit === 0)
      ) {
        throw new BadRequestException('Invalid ledger line');
      }
      debits += entry.debit;
      credits += entry.credit;
    }
    if (
      !Number.isSafeInteger(debits) ||
      !Number.isSafeInteger(credits) ||
      debits === 0 ||
      debits !== credits
    ) {
      throw new BadRequestException('Ledger transaction must balance');
    }
  }
}
