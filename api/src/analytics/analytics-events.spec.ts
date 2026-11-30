import { analyticsFunnelStages, parseAnalyticsEvent } from '../../../packages/shared/src';

describe('shared analytics event schema', () => {
  const timestamp = '2026-11-01T10:00:00.000Z';

  it('accepts a known event and bounded dimensions', () => {
    expect(
      parseAnalyticsEvent({
        name: 'ad_published',
        occurredAt: timestamp,
        deliveryMode: 'online',
      }),
    ).toEqual({
      name: 'ad_published',
      occurredAt: timestamp,
      deliveryMode: 'online',
    });
  });

  it('requires UTC instants', () => {
    expect(() =>
      parseAnalyticsEvent({
        name: 'ad_viewed',
        occurredAt: '2026-11-01T13:30:00+03:30',
      }),
    ).toThrow();
  });

  it.each([
    { email: 'person@example.com' },
    { password: 'secret' },
    { token: 'credential' },
    { sessionLink: 'https://example.test/meeting' },
    { query: 'free-form search phrase' },
    { userId: 'private-account-id' },
    { paymentAmount: 120000 },
  ])('rejects unapproved or sensitive fields: %o', (sensitiveFields) => {
    expect(() =>
      parseAnalyticsEvent({
        name: 'ad_viewed',
        occurredAt: timestamp,
        ...sensitiveFields,
      }),
    ).toThrow();
  });

  it('rejects unknown event names and out-of-range dimensions', () => {
    expect(() =>
      parseAnalyticsEvent({ name: 'user_deleted', occurredAt: timestamp }),
    ).toThrow();
    expect(() =>
      parseAnalyticsEvent({
        name: 'search_results_viewed',
        occurredAt: timestamp,
        resultCount: 'many',
      }),
    ).toThrow();
  });

  it('defines a unique, ordered funnel of known events', () => {
    expect(new Set(analyticsFunnelStages).size).toBe(
      analyticsFunnelStages.length,
    );
    expect(analyticsFunnelStages[0]).toBe('signup_started');
    expect(analyticsFunnelStages).toContain('payment_verified');
    expect(analyticsFunnelStages).toContain('resource_delivered');
    for (const name of analyticsFunnelStages) {
      expect(() =>
        parseAnalyticsEvent({
          name,
          occurredAt: timestamp,
          ...(name === 'search_results_viewed'
            ? { resultCount: '0' as const }
            : {}),
        }),
      ).not.toThrow();
    }
  });
});
