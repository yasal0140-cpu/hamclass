import { UnauthorizedException } from '@nestjs/common';
import JwtStrategy from './jwt.strategy';

describe('JwtStrategy age confirmation', () => {
  const originalSecret = process.env.JWT_SECRET;
  const mockPrismaService = { user: { findUnique: jest.fn() } };
  let strategy: JwtStrategy;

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
    strategy = new JwtStrategy(mockPrismaService as any);
  });

  it('rejects existing accounts without an age confirmation', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: true,
      adultConfirmedAt: null,
    });

    await expect(
      strategy.validate(
        { path: '/api/v1/bookings' } as any,
        { sub: 'user-1', email: 'user@example.com' },
      ),
    ).rejects.toThrow(new UnauthorizedException('Age confirmation required'));
  });

  it('allows unconfirmed users to reach only the age confirmation route', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: true,
      adultConfirmedAt: null,
    });

    await expect(
      strategy.validate(
        { path: '/api/v1/users/confirm-age' } as any,
        { sub: 'user-1', email: 'user@example.com' },
      ),
    ).resolves.toMatchObject({ id: 'user-1' });
  });

  it('allows verified users who confirmed they are at least 18', async () => {
    const user = {
      id: 'user-1',
      emailVerified: true,
      adultConfirmedAt: new Date('2026-01-01T00:00:00.000Z'),
      passwordHash: 'secret-hash',
    };
    mockPrismaService.user.findUnique.mockResolvedValue(user);

    await expect(
      strategy.validate(
        { path: '/api/v1/bookings' } as any,
        { sub: 'user-1', email: 'user@example.com' },
      ),
    ).resolves.toEqual({
      id: 'user-1',
      emailVerified: true,
      adultConfirmedAt: user.adultConfirmedAt,
    });
  });
});
