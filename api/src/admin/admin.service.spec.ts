import AdminService from './admin.service';

const mockPrismaService = {
  ad: { count: jest.fn() },
  payment: { count: jest.fn() },
};

describe('AdminService pilot metrics', () => {
  let service: AdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminService(mockPrismaService as any);
  });

  it('returns only aggregate counts for the current UTC month', async () => {
    const now = new Date('2026-03-15T12:30:00.000Z');
    mockPrismaService.ad.count.mockResolvedValue(7);
    mockPrismaService.payment.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(5);

    const result = await service.getPilotMetrics(now);

    expect(result).toMatchObject({
      status: 'provisional',
      period: {
        start: '2026-03-01T00:00:00.000Z',
        end: '2026-03-15T12:30:00.000Z',
        timezone: 'UTC',
      },
      metrics: {
        activeTutoringAds: { value: 7 },
        paidClassesRated: { numerator: 2, denominator: 3, rate: 2 / 3 },
        successfulTransactions: { value: 5 },
        adViewToRequestConversion: {
          value: null,
          status: 'blocked_pending_privacy_review',
        },
        adPostingTime: {
          value: null,
          status: 'blocked_pending_privacy_review',
        },
      },
    });
    expect(JSON.stringify(result)).not.toMatch(
      /email|userId|paymentId|providerRef/i,
    );
    expect(mockPrismaService.ad.count).toHaveBeenCalledWith({
      where: { status: 'active' },
    });
    expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(1, {
      where: {
        createdAt: {
          gte: new Date('2026-03-01T00:00:00.000Z'),
          lt: now,
        },
        type: 'class',
        status: { in: ['held', 'released'] },
      },
    });
    expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(2, {
      where: {
        createdAt: {
          gte: new Date('2026-03-01T00:00:00.000Z'),
          lt: now,
        },
        type: 'class',
        status: { in: ['held', 'released'] },
        booking: { is: { review: { isNot: null } } },
      },
    });
    expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(3, {
      where: {
        createdAt: {
          gte: new Date('2026-03-01T00:00:00.000Z'),
          lt: now,
        },
        status: { in: ['held', 'released'] },
      },
    });
  });

  it('returns a null rating rate when there are no eligible class payments', async () => {
    mockPrismaService.ad.count.mockResolvedValue(0);
    mockPrismaService.payment.count.mockResolvedValue(0);

    const result = await service.getPilotMetrics(
      new Date('2026-03-15T12:30:00.000Z'),
    );

    expect(result.metrics.paidClassesRated).toMatchObject({
      numerator: 0,
      denominator: 0,
      rate: null,
    });
  });

  it('surfaces database errors instead of returning partial metrics', async () => {
    const databaseError = new Error('Database unavailable');
    mockPrismaService.ad.count.mockRejectedValue(databaseError);
    mockPrismaService.payment.count.mockResolvedValue(0);

    await expect(
      service.getPilotMetrics(new Date('2026-03-15T12:30:00.000Z')),
    ).rejects.toBe(databaseError);
  });
});
