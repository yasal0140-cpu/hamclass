import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import JwtStrategy from './jwt.strategy';

describe('JwtStrategy age confirmation', () => {
  const originalSecret = process.env.JWT_SECRET;
  const mockPrismaService = {
    session: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  let strategy: JwtStrategy;
  const verifiedUser = {
    id: 'user-1',
    email: 'user@example.com',
    status: 'active',
    deletedAt: null,
    emailVerified: true,
    adultConfirmedAt: new Date('2026-01-01T00:00:00.000Z'),
    passwordHash: 'secret-hash',
    userRoles: [{ role: { name: 'user' } }],
  };
  const token = 'session-token';
  const sessionId = 'session-1';

  beforeAll(() => {
    process.env.JWT_SECRET = 'test-secret-with-more-than-32-characters';
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrismaService.session.findUnique.mockResolvedValue({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: verifiedUser,
    });
    mockPrismaService.session.updateMany.mockResolvedValue({ count: 1 });
    strategy = new JwtStrategy(mockPrismaService as any);
  });

  it('rejects existing accounts without an age confirmation', async () => {
    mockPrismaService.session.findUnique.mockResolvedValue({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      adultConfirmedAt: null,
      user: { ...verifiedUser, adultConfirmedAt: null },
    });

    await expect(
      strategy.validate(
        { path: '/api/v1/bookings', headers: { cookie: `session=${token}` } },
        {
          sub: 'user-1',
          sid: sessionId,
        },
      ),
    ).rejects.toThrow(new UnauthorizedException('Age confirmation required'));
  });

  it('allows unconfirmed users to reach only the age confirmation route', async () => {
    mockPrismaService.session.findUnique.mockResolvedValue({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { ...verifiedUser, adultConfirmedAt: null },
    });

    await expect(
      strategy.validate(
        {
          path: '/api/v1/users/confirm-age',
          headers: { cookie: `session=${token}` },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).resolves.toMatchObject({ id: 'user-1', sessionId });
  });

  it('allows verified users who confirmed they are at least 18', async () => {
    await expect(
      strategy.validate(
        {
          path: '/api/v1/bookings',
          headers: { cookie: `session=${token}` },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).resolves.toEqual({
      id: 'user-1',
      email: 'user@example.com',
      status: 'active',
      deletedAt: null,
      emailVerified: true,
      adultConfirmedAt: verifiedUser.adultConfirmedAt,
      roles: ['user'],
      sessionId,
    });
    expect(mockPrismaService.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: sessionId,
          revokedAt: null,
          expiresAt: { gt: expect.any(Date) },
          absoluteExpiresAt: { gt: expect.any(Date) },
        }),
        data: expect.objectContaining({
          lastActivityAt: expect.any(Date),
          expiresAt: expect.any(Date),
        }),
      }),
    );
  });

  it('treats an unverified user as verified when verification is off (default)', async () => {
    mockPrismaService.session.findUnique.mockResolvedValueOnce({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { ...verifiedUser, emailVerified: false },
    });

    await expect(
      strategy.validate(
        { path: '/api/v1/bookings', headers: { cookie: `session=${token}` } },
        { sub: 'user-1', sid: sessionId },
      ),
    ).resolves.toMatchObject({ id: 'user-1', emailVerified: false });
  });

  it('rejects an unverified user when REQUIRE_EMAIL_VERIFICATION=true', async () => {
    const previous = process.env.REQUIRE_EMAIL_VERIFICATION;
    process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
    try {
      mockPrismaService.session.findUnique.mockResolvedValueOnce({
        id: sessionId,
        userId: verifiedUser.id,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 60_000),
        absoluteExpiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        user: { ...verifiedUser, emailVerified: false },
      });

      await expect(
        strategy.validate(
          { path: '/api/v1/bookings', headers: { cookie: `session=${token}` } },
          { sub: 'user-1', sid: sessionId },
        ),
      ).rejects.toThrow(new UnauthorizedException('Email not verified'));
    } finally {
      if (previous === undefined) {
        delete process.env.REQUIRE_EMAIL_VERIFICATION;
      } else {
        process.env.REQUIRE_EMAIL_VERIFICATION = previous;
      }
    }
  });

  it.each([
    { expiresAt: new Date(Date.now() - 1000) },
    { absoluteExpiresAt: new Date(Date.now() - 1000) },
    { revokedAt: new Date() },
  ])('rejects expired or revoked sessions', async (changes) => {
    mockPrismaService.session.findUnique.mockResolvedValueOnce({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: verifiedUser,
      ...changes,
    });

    await expect(
      strategy.validate(
        {
          path: '/api/v1/bookings',
          headers: { cookie: `session=${token}` },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token that does not match the stored session hash', async () => {
    await expect(
      strategy.validate(
        {
          path: '/api/v1/bookings',
          headers: { cookie: 'session=other-token' },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a guest request without a session cookie', async () => {
    await expect(
      strategy.validate(
        { path: '/api/v1/bookings', headers: {} },
        { sub: 'user-1', sid: sessionId },
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrismaService.session.findUnique).not.toHaveBeenCalled();
  });

  it('rejects accounts without an assigned application role', async () => {
    mockPrismaService.session.findUnique.mockResolvedValueOnce({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { ...verifiedUser, userRoles: [] },
    });

    await expect(
      strategy.validate(
        {
          path: '/api/v1/bookings',
          headers: { cookie: `session=${token}` },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects suspended or soft-deleted accounts', async () => {
    mockPrismaService.session.findUnique.mockResolvedValueOnce({
      id: sessionId,
      userId: verifiedUser.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: { ...verifiedUser, status: 'suspended' },
    });

    await expect(
      strategy.validate(
        {
          path: '/api/v1/bookings',
          headers: { cookie: `session=${token}` },
        },
        { sub: 'user-1', sid: sessionId },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });
});
