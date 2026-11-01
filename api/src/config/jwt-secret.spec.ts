import { getRequiredJwtSecret } from './jwt-secret';

describe('getRequiredJwtSecret', () => {
  it('returns a configured secret with at least 32 characters', () => {
    const secret = 'a'.repeat(32);

    expect(getRequiredJwtSecret(secret)).toBe(secret);
  });

  it.each([undefined, '', 'short', 'a'.repeat(31), ` ${'a'.repeat(32)}`])(
    'rejects a missing, too-short, or malformed secret',
    (secret) => {
      expect(() => getRequiredJwtSecret(secret)).toThrow(
        'JWT_SECRET must be set to a randomly generated value of at least 32 characters.',
      );
    },
  );
});
