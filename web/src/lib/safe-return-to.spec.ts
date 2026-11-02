import { getSafeReturnTo } from './safe-return-to';

describe('getSafeReturnTo', () => {
  it('keeps a safe same-origin action path, query, and fragment', () => {
    expect(
      getSafeReturnTo('/booking/create?ad=123#time', 'https://course.test'),
    ).toBe('/booking/create?ad=123#time');
  });

  it.each([
    'https://attacker.test/path',
    '//attacker.test/path',
    '/\\attacker.test',
    'javascript:alert(1)',
    '',
    null,
  ])('rejects unsafe return target %s', (value) => {
    expect(getSafeReturnTo(value, 'https://course.test')).toBeNull();
  });
});
