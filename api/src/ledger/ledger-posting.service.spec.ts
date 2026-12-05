import { BadRequestException } from '@nestjs/common';
import {
  LedgerPostingService,
  LedgerPostingInput,
} from './ledger-posting.service';

describe('LedgerPostingService', () => {
  const input: LedgerPostingInput = {
    idempotencyKey: 'payment:1',
    referenceType: 'payment',
    referenceId: 'payment-id',
    entries: [
      {
        accountCode: 'provider_clearing',
        accountType: 'asset',
        debit: 1000,
        credit: 0,
      },
      {
        accountCode: 'tutor_pending:user-id',
        accountType: 'liability',
        userId: 'user-id',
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
  };
  const transaction = {
    ledgerTransaction: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    ledgerAccount: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    ledgerPosting: {
      create: jest.fn(),
      aggregate: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn(),
    ledgerAccount: { findUnique: jest.fn() },
    ledgerPosting: { aggregate: jest.fn() },
  };
  let service: LedgerPostingService;

  beforeEach(() => {
    jest.clearAllMocks();
    transaction.ledgerTransaction.findUnique.mockResolvedValue(null);
    transaction.ledgerTransaction.create.mockResolvedValue({ id: 'tx-1' });
    transaction.ledgerAccount.findUnique.mockResolvedValue(null);
    transaction.$queryRaw.mockResolvedValue([{ id: 'account-1' }]);
    transaction.ledgerPosting.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => data,
    );
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    service = new LedgerPostingService(prisma as any);
  });

  it('posts balanced entries in one serializable transaction', async () => {
    await expect(service.post(input)).resolves.toMatchObject({
      id: 'tx-1',
      entries: expect.arrayContaining([
        expect.objectContaining({ debit: 1000, credit: 0 }),
      ]),
    });

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(transaction.ledgerPosting.create).toHaveBeenCalledTimes(3);
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it('reads existing accounts instead of writing them', async () => {
    transaction.ledgerAccount.findUnique.mockResolvedValue({
      id: 'existing-account',
    });

    await service.post(input);

    expect(transaction.$queryRaw).not.toHaveBeenCalled();
    expect(transaction.ledgerPosting.create).toHaveBeenCalledTimes(3);
  });

  it('returns an existing transaction for a repeated idempotency key', async () => {
    transaction.ledgerTransaction.findUnique.mockResolvedValue({
      id: 'tx-existing',
      entries: [],
    });

    await expect(service.post(input)).resolves.toMatchObject({
      id: 'tx-existing',
    });
    expect(transaction.ledgerTransaction.create).not.toHaveBeenCalled();
    expect(transaction.ledgerPosting.create).not.toHaveBeenCalled();
  });

  it('corrects a posting with a new reversed posting', async () => {
    await service.reverse(input, 'payment:1:reversal', 'admin-id');

    expect(transaction.ledgerTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        idempotencyKey: 'payment:1:reversal',
        referenceType: 'reversal',
        actorId: 'admin-id',
      }),
    });
    expect(transaction.ledgerPosting.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ debit: 0, credit: 1000 }),
      }),
    );
  });

  it('rejects unbalanced, empty, and invalid postings before writing', async () => {
    await expect(
      service.post({
        ...input,
        entries: input.entries.slice(0, 2),
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(service.post({ ...input, entries: [] })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.post({
        ...input,
        entries: input.entries.map((entry, index) =>
          index === 0 ? { ...entry, debit: Number.NaN } : entry,
        ),
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('derives account balances from append-only postings', async () => {
    prisma.ledgerAccount.findUnique.mockResolvedValue({ id: 'account-1' });
    prisma.ledgerPosting.aggregate.mockResolvedValue({
      _sum: { debit: 1200, credit: 400 },
    });

    await expect(service.getBalance('provider_clearing')).resolves.toEqual({
      accountCode: 'provider_clearing',
      debits: 1200,
      credits: 400,
      net: 800,
    });
  });
});
