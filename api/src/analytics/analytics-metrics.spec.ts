import { analyticsMetrics, calculateRate } from '../../../packages/shared/src';

describe('analytics metric definitions', () => {
  it('defines each proposed PRD metric exactly once', () => {
    const ids = analyticsMetrics.map((metric) => metric.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([
      'active_tutoring_ads',
      'ad_view_to_request_conversion',
      'paid_classes_rated',
      'successful_transactions',
      'ad_posting_time',
    ]);
  });

  it('blocks metrics requiring privacy-sensitive event linkage', () => {
    expect(
      analyticsMetrics
        .filter((metric) => metric.status === 'blocked')
        .map((metric) => metric.id),
    ).toEqual(['ad_view_to_request_conversion', 'ad_posting_time']);
  });
});

describe('calculateRate', () => {
  it('calculates a ratio without applying implicit rounding', () => {
    expect(calculateRate(1, 3)).toBeCloseTo(1 / 3);
  });

  it('returns null when the denominator has no observations', () => {
    expect(calculateRate(0, 0)).toBeNull();
  });

  it.each([
    [-1, 5],
    [6, 5],
    [1.5, 5],
    [Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 1],
  ])('rejects invalid counts (%s / %s)', (numerator, denominator) => {
    expect(() => calculateRate(numerator, denominator)).toThrow(RangeError);
  });
});
