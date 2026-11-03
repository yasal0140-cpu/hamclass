import { BadRequestException } from '@nestjs/common';
import { PayoutService } from './payout.service';

describe('PayoutService', () => {
  const requests = new Map<string, { id: string; amount: number }>();
  const transaction = {
    user: {
      findUnique: jest.fn().mockResolvedValue({
        status: 'active',
        emailVerified: true,
        adultConfirmedAt: new Date(),
        deletedAt: null,
      }),
    },
    payoutRequest: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    payoutAccount: { findFirst: jest.fn() },
    ledgerAccount: { findUnique: jest.fn() },
    ledgerPosting: { aggregate: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const prisma = { $transaction: jest.fn() };
  const ledgerPosting = { postInTransaction: jest.fn() };
  let available: number;
  let transactionTail: Promise<void>;
  let service: PayoutService;

  beforeEach(() => {
    jest.clearAllMocks();
    requests.clear();
    available = 1000;
    transactionTail = Promise.resolve();
    transaction.payoutRequest.findUnique.mockImplementation(
      async ({ where }: { where: { idempotencyKey: string } }) =>
        requests.get(where.idempotencyKey) ?? null,
    );
    transaction.payoutRequest.create.mockImplementation(
      async ({
        data,
      }: {
        data: { idempotencyKey: string; amount: number };
      }) => {
        const request = { id: `payout-${requests.size + 1}`, ...data };
        requests.set(data.idempotencyKey, request);
        return request;
      },
    );
    transaction.payoutAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'active',
    });
    transaction.ledgerAccount.findUnique.mockResolvedValue({ id: 'ledger-1' });
    transaction.ledgerPosting.aggregate.mockImplementation(async () => ({
      _sum: { debit: 0, credit: available },
    }));
    ledgerPosting.postInTransaction.mockImplementation(
      async (_tx, input: { entries: Array<{ debit: number }> }) => {
        available -= input.entries[0].debit;
      },
    );
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) => {
        const current = transactionTail.then(() => callback(transaction));
        transactionTail = current.then(
          () => undefined,
          () => undefined,
        );
        return current;
      },
    );
    service = new PayoutService(prisma as any, ledgerPosting as any);
  });

  it('reserves balance transactionally and rejects concurrent over-reservation', async () => {
    const results = await Promise.allSettled([
      service.reserve('tutor-1', 'account-1', 700, 'payout-1'),
      service.reserve('tutor-1', 'account-1', 700, 'payout-2'),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    expect(available).toBe(300);
    expect(transaction.payoutRequest.create).toHaveBeenCalledTimes(1);
  });

  it('returns the original payout for a repeated idempotency key', async () => {
    const result = await service.reserve(
      'tutor-1',
      'account-1',
      200,
      'payout-same',
    );
    const repeated = await service.reserve(
      'tutor-1',
      'account-1',
      200,
      'payout-same',
    );

    expect(repeated).toEqual(result);
    expect(available).toBe(800);
    expect(transaction.payoutRequest.create).toHaveBeenCalledTimes(1);
  });

  it('rejects reusing a payout idempotency key for different details', async () => {
    await service.reserve('tutor-1', 'account-1', 200, 'payout-same');

    await expect(
      service.reserve('tutor-1', 'account-1', 300, 'payout-same'),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.payoutRequest.create).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid payout amounts before opening a transaction', async () => {
    await expect(
      service.reserve('tutor-1', 'account-1', 0, 'bad'),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
