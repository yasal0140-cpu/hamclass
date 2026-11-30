import { AnalyticsService } from './analytics.service';

function createPrismaMock() {
  return {
    analyticsEvent: {
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
}

describe('AnalyticsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AnalyticsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new AnalyticsService(prisma as any);
  });

  it('stores only an allow-listed event and approved dimensions', async () => {
    await service.track('search_results_viewed', {
      eventKey: 'search:one',
      dimensions: { resultCount: '6-20' },
    });

    expect(prisma.analyticsEvent.createMany).toHaveBeenCalledWith({
      data: [
        {
          name: 'search_results_viewed',
          eventKey: 'search:one',
          occurredAt: expect.any(Date),
          dimensions: { resultCount: '6-20' },
        },
      ],
      skipDuplicates: true,
    });
  });

  it('drops events carrying private or unapproved fields', async () => {
    await service.track('ad_viewed', {
      dimensions: {
        email: 'learner@example.com',
        query: 'private search phrase',
      } as any,
    });

    expect(prisma.analyticsEvent.createMany).not.toHaveBeenCalled();
  });

  it('never lets an analytics write break the request', async () => {
    prisma.analyticsEvent.createMany.mockRejectedValueOnce(
      new Error('database offline'),
    );

    await expect(service.track('ad_viewed')).resolves.toBeUndefined();
  });

  it('returns the ordered funnel with counts and share of sign-ups', async () => {
    prisma.analyticsEvent.groupBy.mockResolvedValue([
      { name: 'signup_started', _count: { _all: 10 } },
      { name: 'email_verified', _count: { _all: 8 } },
      { name: 'payment_verified', _count: { _all: 3 } },
    ]);

    const result = await service.funnel(30);

    expect(result.stages.map((stage) => stage.name)).toEqual([
      'signup_started',
      'email_verified',
      'profile_completed',
      'ad_published',
      'search_submitted',
      'search_results_viewed',
      'ad_viewed',
      'booking_requested',
      'booking_accepted',
      'payment_verified',
      'booking_released',
      'review_submitted',
      'resource_listing_published',
      'resource_payment_verified',
      'resource_delivered',
    ]);
    expect(result.stages[0]).toMatchObject({ count: 10, shareOfFirst: 1 });
    expect(result.stages[1]).toMatchObject({ count: 8, shareOfFirst: 0.8 });
    expect(result.stages[2]).toMatchObject({ count: 0, shareOfFirst: 0 });
    expect(result.totalEvents).toBe(21);
  });

  it('clamps the reporting window and returns null shares without sign-ups', async () => {
    const result = await service.funnel(10_000);

    expect(result.period.days).toBe(365);
    expect(result.stages.every((stage) => stage.shareOfFirst === null)).toBe(
      true,
    );
  });
});
