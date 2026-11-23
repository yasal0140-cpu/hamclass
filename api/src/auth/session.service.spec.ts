import { createHash } from 'crypto';
import { SessionService } from './session.service';

describe('SessionService', () => {
  const transaction = {
    session: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const prisma = { $transaction: jest.fn(), session: { updateMany: jest.fn() } };
  const jwt = { sign: jest.fn() };
  let service: SessionService;

  beforeEach(() => {
    jest.clearAllMocks();
    jwt.sign.mockReturnValue('signed-session-token');
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    service = new SessionService(prisma as any, jwt as any);
  });

  it('creates a hashed database session with idle and absolute expiry', async () => {
    const before = Date.now();
    const result = await service.createSession({
      id: 'user-1',
      email: 'user@example.com',
    });

    expect(result.token).toBe('signed-session-token');
    expect(result.sessionId).toEqual(expect.any(String));
    expect(jwt.sign).toHaveBeenCalledWith(
      {
        sub: 'user-1',
        email: 'user@example.com',
        sid: result.sessionId,
      },
      { expiresIn: 7 * 24 * 60 * 60 },
    );
    expect(transaction.session.create).toHaveBeenCalledWith({
      data: {
        id: result.sessionId,
        userId: 'user-1',
        tokenHash: createHash('sha256')
          .update('signed-session-token')
          .digest('hex'),
        expiresAt: expect.any(Date),
        absoluteExpiresAt: expect.any(Date),
        lastActivityAt: expect.any(Date),
        reauthenticatedAt: expect.any(Date),
      },
    });
    const createData = transaction.session.create.mock.calls[0][0].data;
    expect(createData.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 29 * 60 * 1000,
    );
    expect(createData.expiresAt.getTime()).toBeLessThanOrEqual(
      before + 31 * 60 * 1000,
    );
    expect(createData.absoluteExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 7 * 24 * 60 * 60 * 1000,
    );
  });

  it('revokes the presented session when rotating during login', async () => {
    await service.createSession(
      { id: 'user-1', email: 'user@example.com' },
      'previous-token',
    );

    expect(transaction.session.updateMany).toHaveBeenCalledWith({
      where: {
        tokenHash: createHash('sha256').update('previous-token').digest('hex'),
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('revokes one device or all of a user’s sessions', async () => {
    await service.revokeSession('user-1', 'session-1');
    await service.revokeAllSessions('user-1');

    expect(prisma.session.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'session-1', userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.session.updateMany).toHaveBeenNthCalledWith(2, {
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
