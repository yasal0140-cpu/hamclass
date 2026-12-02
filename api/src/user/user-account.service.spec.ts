import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { UserAccountService } from './user-account.service';
import { encryptField } from '../security/field-encryption';

describe('UserAccountService', () => {
  const user = {
    id: 'user-1',
    name: 'Student',
    email: 'student@example.com',
    username: 'student',
    university: 'University',
    universityId: 'university-1',
    major: 'Math',
    biography: 'About me',
    photo: null,
    emailVerified: true,
    status: 'active',
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    passwordHash: '$argon2id$hash',
  };
  const transaction = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    ad: { findMany: jest.fn(), updateMany: jest.fn() },
    resource: { findMany: jest.fn(), updateMany: jest.fn() },
    review: { findMany: jest.fn(), updateMany: jest.fn() },
    auditLog: { create: jest.fn(), findMany: jest.fn() },
    consent: { findMany: jest.fn() },
    booking: { findMany: jest.fn() },
    resourceOrder: { findMany: jest.fn() },
    payment: { findMany: jest.fn() },
    financialTransaction: { findMany: jest.fn() },
    notification: { findMany: jest.fn() },
    report: { findMany: jest.fn() },
    payoutAccount: { findMany: jest.fn() },
    payoutRequest: { findMany: jest.fn() },
    entitlement: { findMany: jest.fn() },
    session: { findMany: jest.fn(), updateMany: jest.fn() },
    emailVerification: { findMany: jest.fn(), updateMany: jest.fn() },
    passwordReset: { findMany: jest.fn(), updateMany: jest.fn() },
    ledgerEntry: { findMany: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn(),
    user: { findUnique: jest.fn() },
  };
  const users = { validateUser: jest.fn() };
  let service: UserAccountService;

  beforeEach(() => {
    jest.clearAllMocks();
    transaction.user.findUnique.mockResolvedValue(user);
    for (const [model, methods] of Object.entries(transaction)) {
      if (model === 'user' || model === 'auditLog') continue;
      for (const method of Object.values(methods)) {
        (method as jest.Mock).mockResolvedValue([]);
      }
    }
    transaction.auditLog.create.mockResolvedValue({});
    transaction.auditLog.findMany.mockResolvedValue([]);
    transaction.user.update.mockResolvedValue({});
    transaction.session.updateMany.mockResolvedValue({ count: 1 });
    transaction.emailVerification.updateMany.mockResolvedValue({ count: 1 });
    transaction.passwordReset.updateMany.mockResolvedValue({ count: 1 });
    transaction.ad.updateMany.mockResolvedValue({ count: 1 });
    transaction.resource.updateMany.mockResolvedValue({ count: 1 });
    transaction.review.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    service = new UserAccountService(prisma as any, users as any);
  });

  it('exports only the requester data and excludes password and token hashes', async () => {
    users.validateUser.mockResolvedValue(true);
    transaction.booking.findMany.mockResolvedValue([
      {
        id: 'booking-1',
        learnerId: 'user-1',
        tutorId: 'other-user',
        status: 'completed',
        startTime: new Date(),
        endTime: new Date(),
        priceTotal: 1000,
        commission: 120,
        tutorShare: 880,
        refundAmount: null,
        tutorRelease: null,
        createdAt: new Date(),
        payment: null,
      },
    ]);

    const result = await service.exportAccount('user-1', 'current-password');

    expect(result.profile).toMatchObject({
      id: 'user-1',
      email: 'student@example.com',
    });
    expect(result).not.toHaveProperty('profile.passwordHash');
    expect(result.bookings[0]).not.toHaveProperty('learnerId');
    expect(result.bookings[0]).not.toHaveProperty('tutorId');
    expect(result.bookings[0].participantRole).toBe('learner');
    expect(transaction.emailVerification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ tokenHash: true }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'account.export.requested',
          details: JSON.stringify({ passwordConfirmed: true }),
        }),
      }),
    );
  });

  it('decrypts payout references in the requester export', async () => {
    process.env.FIELD_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString('base64');
    users.validateUser.mockResolvedValue(true);
    transaction.payoutAccount.findMany.mockResolvedValue([
      {
        id: 'account-1',
        provider: 'bank',
        reference: encryptField('IR820540102680020817909002'),
        status: 'active',
        createdAt: new Date(),
      },
    ]);

    const result = await service.exportAccount('user-1', 'current-password');

    expect(result.payoutAccounts[0].reference).toBe(
      'IR820540102680020817909002',
    );
    delete process.env.FIELD_ENCRYPTION_KEY;
  });

  it('audits a failed password confirmation before denying export', async () => {
    users.validateUser.mockResolvedValue(false);

    await expect(
      service.exportAccount('user-1', 'wrong-password'),
    ).rejects.toThrow(UnauthorizedException);

    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'account.export.requested',
          details: JSON.stringify({ passwordConfirmed: false }),
        }),
      }),
    );
    expect(transaction.consent.findMany).not.toHaveBeenCalled();
  });

  it('revokes sessions, consumes outstanding tokens, and anonymizes on deletion', async () => {
    users.validateUser.mockResolvedValue(true);

    await expect(
      service.requestDeletion('user-1', 'current-password'),
    ).resolves.toEqual({ message: 'Account deletion completed' });

    expect(transaction.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', revokedAt: null },
      }),
    );
    expect(transaction.emailVerification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', used: false },
      data: { used: true },
    });
    expect(transaction.passwordReset.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', used: false },
      data: { used: true },
    });
    expect(transaction.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          email: 'deleted+user-1@example.invalid',
          username: 'deleted-user-1',
          status: 'deleted',
          deletedAt: expect.any(Date),
          passwordHash: null,
        }),
      }),
    );
    expect(transaction.ad.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', deletedAt: null },
        data: expect.objectContaining({ status: 'archived' }),
      }),
    );
    expect(transaction.resource.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sellerId: 'user-1', deletedAt: null },
        data: expect.objectContaining({ status: 'archived' }),
      }),
    );
    expect(transaction.review.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { booking: { learnerId: 'user-1' }, deletedAt: null },
        data: expect.objectContaining({ status: 'hidden' }),
      }),
    );
    expect(transaction.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'account.deletion.requested',
        }),
      }),
    );
  });

  it('audits and denies a deletion with an incorrect password', async () => {
    users.validateUser.mockResolvedValue(false);

    await expect(
      service.requestDeletion('user-1', 'wrong-password'),
    ).rejects.toThrow(UnauthorizedException);

    expect(transaction.auditLog.create).toHaveBeenCalled();
    expect(transaction.session.updateMany).not.toHaveBeenCalled();
    expect(transaction.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ['owner', 'user-1', [], true],
    ['non-owner', 'other-user', [], false],
    ['guest role', 'other-user', ['guest'], false],
    ['user role', 'other-user', ['user'], false],
    ['moderator', 'other-user', ['moderator'], true],
    ['finance admin', 'other-user', ['finance-admin'], false],
    ['super admin', 'other-user', ['super-admin'], true],
  ] as const)(
    '%s account access is enforced',
    async (_case, actorId, roles, allowed) => {
      const safeUser = {
        id: user.id,
        name: user.name,
        username: user.username,
        university: user.university,
        universityId: user.universityId,
        major: user.major,
        biography: user.biography,
        photo: user.photo,
        emailVerified: user.emailVerified,
        status: user.status,
        deletedAt: user.deletedAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };
      prisma.user.findUnique.mockResolvedValue(safeUser);

      if (allowed) {
        await expect(
          service.findUser('user-1', actorId, roles),
        ).resolves.not.toHaveProperty('passwordHash');
      } else {
        await expect(
          service.findUser('user-1', actorId, roles),
        ).rejects.toThrow(ForbiddenException);
      }
    },
  );
});
