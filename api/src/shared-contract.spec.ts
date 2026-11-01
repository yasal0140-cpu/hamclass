import {
  calculateClassAmounts,
  formatTehranTime,
  normalizeUniversityName,
  parseUtcInstant,
  permissionNames,
  rialsToToman,
} from '../../packages/shared/src';

describe('shared course-project utilities', () => {
  it('calculates integer-rial commission with deterministic half-up rounding', () => {
    expect(calculateClassAmounts(1_000_000)).toEqual({
      grossRials: 1_000_000,
      commissionRials: 120_000,
      tutorShareRials: 880_000,
    });
    expect(calculateClassAmounts(5).commissionRials).toBe(1);
    expect(() => calculateClassAmounts(-1)).toThrow(RangeError);
  });

  it('converts rials to toman and formats instants in Tehran time', () => {
    expect(rialsToToman(12_340)).toBe(1_234);
    expect(() => rialsToToman(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    expect(parseUtcInstant('2026-01-01T00:00:00.000Z').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
    expect(() => parseUtcInstant('2026-01-01T03:30:00+03:30')).toThrow(
      RangeError,
    );
    expect(formatTehranTime(new Date('2026-01-01T00:00:00.000Z'))).toContain(
      '۳:۳۰',
    );
  });

  it('shares Persian normalization and permission names', () => {
    expect(normalizeUniversityName('دانشگاه‌ كاشان ١٢۳')).toBe(
      'دانشگاه کاشان 123',
    );
    expect(permissionNames.admin.moderateContent).toBe(
      'admin:moderate-content',
    );
  });
});
