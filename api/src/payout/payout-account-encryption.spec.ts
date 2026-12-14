import { ForbiddenException } from '@nestjs/common';
import { PayoutService } from './payout.service';
import { encryptField } from '../security/field-encryption';

const KEY = Buffer.alloc(32, 9).toString('base64');
const originalKey = process.env.FIELD_ENCRYPTION_KEY;

describe('PayoutService payout-account field encryption', () => {
  const prisma = {
    payoutAccount: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    payoutRequest: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };
  let service: PayoutService;

  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEY = KEY;
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.FIELD_ENCRYPTION_KEY;
    else process.env.FIELD_ENCRYPTION_KEY = originalKey;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PayoutService(prisma as any, {} as any);
  });

  it('encrypts a new payout reference at rest and returns it to the owner', async () => {
    prisma.payoutAccount.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'account-1',
        ...data,
      }),
    );

    const result = await service.createPayoutAccount('user-1', {
      provider: 'bank',
      reference: 'IR820540102680020817909002',
      accountHolderName: 'Sara',
    });

    const stored = prisma.payoutAccount.create.mock.calls[0][0].data.reference;
    expect(stored).toMatch(/^enc:v1:/);
    expect(stored).not.toContain('IR820540102680020817909002');
    expect(result.reference).toBe('IR820540102680020817909002');
  });

  it('decrypts accounts for the owner and still reads legacy plaintext', async () => {
    const encrypted = encryptField('IR820540102680020817909002');
    prisma.payoutAccount.findMany.mockResolvedValue([
      { id: 'account-1', reference: encrypted },
      { id: 'account-2', reference: 'legacy-reference' },
    ]);

    const result = await service.getPayoutAccounts('user-1');
    expect(result[0].reference).toBe('IR820540102680020817909002');
    expect(result[1].reference).toBe('legacy-reference');
  });

  it('decrypts the account returned after finance verification', async () => {
    prisma.payoutAccount.findUnique.mockResolvedValue({
      id: 'account-1',
      userId: 'user-1',
      reference: encryptField('IR820540102680020817909002'),
    });
    prisma.payoutAccount.update.mockResolvedValue({
      id: 'account-1',
      userId: 'user-1',
      status: 'active',
      reference: encryptField('IR820540102680020817909002'),
    });

    const result = await service.verifyPayoutAccount(
      'account-1',
      'finance-1',
      ['finance-admin'],
    );
    expect(result.status).toBe('active');
    expect(result.reference).toBe('IR820540102680020817909002');
  });

  it('does not let an owner self-verify a payout account', async () => {
    prisma.payoutAccount.findUnique.mockResolvedValue({
      id: 'account-1',
      userId: 'user-1',
      reference: encryptField('IR820540102680020817909002'),
    });

    await expect(
      service.verifyPayoutAccount('account-1', 'user-1', ['user']),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.payoutAccount.update).not.toHaveBeenCalled();
  });

  it('decrypts payout references in the finance queue', async () => {
    prisma.payoutRequest.findMany.mockResolvedValue([
      {
        id: 'request-1',
        amount: 1000,
        payoutAccount: {
          id: 'account-1',
          reference: encryptField('IR820540102680020817909002'),
        },
      },
    ]);
    prisma.payoutRequest.count.mockResolvedValue(1);

    const result = await service.getPayoutRequestsForFinance(
      undefined,
      '1',
      '20',
    );
    expect(result.data[0].payoutAccount.reference).toBe(
      'IR820540102680020817909002',
    );
    expect(result.total).toBe(1);
  });

  it('rejects an empty or control-character reference before writing', async () => {
    await expect(
      service.createPayoutAccount('user-1', {
        provider: 'bank',
        reference: '  ',
        accountHolderName: 'Sara',
      }),
    ).rejects.toThrow('Payout reference');
    expect(prisma.payoutAccount.create).not.toHaveBeenCalled();
  });
});
