import {
  containsProhibitedPublicText,
  formatJalaliDate,
  formatTehranTime,
  formatToman,
  jalaliDateToGregorian,
  parseUtcInstant,
  rialsToToman,
  tehranDateTimeToUtc,
} from 'shared';

describe('money, date, and public-text helpers', () => {
  it('converts rials to toman and formats integer and fractional boundaries', () => {
    expect(rialsToToman(0)).toBe(0);
    expect(rialsToToman(1)).toBe(0.1);
    expect(rialsToToman(100)).toBe(10);
    expect(formatToman(0)).toContain('۰');
    expect(formatToman(1)).toContain('۰٫۱');
    expect(formatToman(10_000)).toContain('۱٬۰۰۰');
    expect(() => formatToman(Number.MAX_SAFE_INTEGER + 1)).toThrow(
      'safe integer',
    );
  });

  it('requires UTC instants and labels Tehran display time explicitly', () => {
    const instant = parseUtcInstant('2026-03-20T12:00:00.000Z');
    expect(formatTehranTime(instant)).toContain('تهران');
    expect(() => parseUtcInstant('2026-03-20T12:00:00')).toThrow(
      'UTC ISO-8601',
    );
  });

  it('converts selected Asia/Tehran wall time to a UTC instant', () => {
    expect(tehranDateTimeToUtc('2026-03-21', '09:00')).toBe(
      '2026-03-21T05:30:00.000Z',
    );
    expect(tehranDateTimeToUtc('2026-03-21', '00:00')).toBe(
      '2026-03-20T20:30:00.000Z',
    );
    expect(() => tehranDateTimeToUtc('2026-02-30', '09:00')).toThrow(
      'Date is invalid',
    );
  });

  it('formats and converts Jalali dates including Nowruz and month-end', () => {
    expect(formatJalaliDate(new Date('2026-03-21T12:00:00Z'))).toBe(
      '1405/01/01',
    );
    expect(jalaliDateToGregorian('1405/01/01')).toBe('2026-03-21');
    expect(jalaliDateToGregorian('1404/12/29')).toBe('2026-03-20');
    expect(() => jalaliDateToGregorian('1404/12/30')).toThrow(
      'Jalali date does not exist',
    );
    expect(() => jalaliDateToGregorian('1405/13/01')).toThrow(
      'supported calendar',
    );
  });

  it('blocks contact and off-platform payment details with Persian digits', () => {
    expect(containsProhibitedPublicText('پیام به ۰۹۱۲۳۴۵۶۷۸۹')).toBe(true);
    expect(containsProhibitedPublicText('شماره ٠٩١٢٣٤٥٦٧٨٩')).toBe(true);
    expect(containsProhibitedPublicText('email me at tutor@example.com')).toBe(
      true,
    );
    expect(containsProhibitedPublicText('تلگرام @math_tutor')).toBe(true);
    expect(containsProhibitedPublicText('لطفاً پرداخت مستقیم انجام دهید')).toBe(
      true,
    );
    expect(containsProhibitedPublicText('جلسه آموزش ریاضی در دانشگاه')).toBe(
      false,
    );
  });
});
