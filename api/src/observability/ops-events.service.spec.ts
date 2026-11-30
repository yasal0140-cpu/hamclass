import { OpsEventsService } from './ops-events.service';

function createPrismaMock() {
  return {
    operationalEvent: {
      create: jest.fn().mockResolvedValue({ id: 'event-1' }),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    ad: {
      aggregate: jest
        .fn()
        .mockResolvedValue({ _count: { _all: 0 }, _min: { updatedAt: null } }),
    },
    resource: {
      aggregate: jest
        .fn()
        .mockResolvedValue({ _count: { _all: 0 }, _min: { updatedAt: null } }),
    },
    review: {
      aggregate: jest
        .fn()
        .mockResolvedValue({ _count: { _all: 0 }, _min: { createdAt: null } }),
    },
    report: {
      aggregate: jest
        .fn()
        .mockResolvedValue({ _count: { _all: 0 }, _min: { createdAt: null } }),
    },
  };
}

describe('OpsEventsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: OpsEventsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new OpsEventsService(prisma as any);
    jest.useFakeTimers().setSystemTime(new Date('2026-01-10T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('stores an allow-listed outcome with sanitized details', async () => {
    await service.record({
      name: 'payment_release_failed',
      outcome: 'failure',
      severity: 'error',
      value: 1,
      details: 'gateway said learner@example.com token=abcdef123456',
    });

    expect(prisma.operationalEvent.create).toHaveBeenCalledWith({
      data: {
        name: 'payment_release_failed',
        outcome: 'failure',
        severity: 'error',
        value: 1,
        details: 'gateway said [email] token=[redacted]',
        occurredAt: new Date('2026-01-10T12:00:00.000Z'),
      },
    });
  });

  it('never lets an observability write break the domain action', async () => {
    prisma.operationalEvent.create.mockRejectedValueOnce(
      new Error('database offline'),
    );

    await expect(
      service.record({ name: 'resource_download_failed', outcome: 'expired' }),
    ).resolves.toBeUndefined();
  });

  it('aggregates outcomes and returns live queue ages', async () => {
    prisma.operationalEvent.groupBy.mockResolvedValue([
      {
        name: 'resource_download_failed',
        outcome: 'expired',
        _count: { _all: 3 },
        _max: { occurredAt: new Date('2026-01-10T11:00:00.000Z') },
      },
      {
        name: 'resource_download_failed',
        outcome: 'invalid_token',
        _count: { _all: 2 },
        _max: { occurredAt: new Date('2026-01-10T10:00:00.000Z') },
      },
      {
        name: 'support_ticket_opened',
        outcome: 'opened',
        _count: { _all: 1 },
        _max: { occurredAt: new Date('2026-01-10T09:00:00.000Z') },
      },
    ]);
    prisma.operationalEvent.findMany.mockResolvedValue([
      {
        name: 'resource_download_failed',
        outcome: 'expired',
        severity: 'warning',
        value: null,
        details: 'buyer learner@example.com link https://example.com/file',
        occurredAt: new Date('2026-01-10T11:00:00.000Z'),
      },
    ]);
    prisma.ad.aggregate.mockResolvedValue({
      _count: { _all: 2 },
      _min: { updatedAt: new Date('2026-01-10T07:00:00.000Z') },
    });
    prisma.report.aggregate.mockResolvedValue({
      _count: { _all: 1 },
      _min: { createdAt: new Date('2026-01-09T06:00:00.000Z') },
    });

    const result = await service.summary(7);

    expect(result.period.days).toBe(7);
    expect(result.totals).toEqual([
      {
        name: 'resource_download_failed',
        total: 5,
        lastOccurredAt: new Date('2026-01-10T11:00:00.000Z'),
        outcomes: { expired: 3, invalid_token: 2 },
      },
      {
        name: 'support_ticket_opened',
        total: 1,
        lastOccurredAt: new Date('2026-01-10T09:00:00.000Z'),
        outcomes: { opened: 1 },
      },
    ]);
    expect(result.recent[0].details).toBe('buyer [email] link [url]');
    expect(result.queues.ads).toEqual({ count: 2, oldestAgeHours: 5 });
    expect(result.queues.supportReports).toEqual({
      count: 1,
      oldestAgeHours: 30,
    });
  });

  it('clamps the reporting window to 90 days', async () => {
    const result = await service.summary(10_000);
    expect(result.period.days).toBe(90);
  });
});
