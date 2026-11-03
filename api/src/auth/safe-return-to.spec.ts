import { getSafeReturnTo } from './safe-return-to';

describe('getSafeReturnTo', () => {
  it('keeps a safe local path with query and fragment', () => {
    expect(
      getSafeReturnTo('/bookings?ad=123#details', 'https://course.test'),
    ).toBe('/bookings?ad=123#details');
  });

  it.each([
    'https://attacker.test/path',
    '//attacker.test/path',
    '/\\attacker.test',
    'javascript:alert(1)',
    '/path\nheader',
    '',
    null,
    undefined,
  ])('rejects unsafe return targets: %s', (value) => {
    expect(getSafeReturnTo(value, 'https://course.test')).toBeNull();
  });
});
