import {
  isProtectedUsername,
  isStrongPassword,
  normalizeEmail,
  normalizeUsername,
} from './identity';

describe('identity normalization', () => {
  it('normalizes email case and surrounding whitespace', () => {
    expect(normalizeEmail('  Student@Example.COM ')).toBe(
      'student@example.com',
    );
  });

  it('normalizes Persian letters and Arabic/Persian digits in usernames', () => {
    expect(normalizeUsername('  ROOT ')).toBe('root');
    expect(normalizeUsername('علي۱۲۳')).toBe('علی123');
    expect(isProtectedUsername('ADMIN')).toBe(true);
  });

  it('requires a long password with varied character classes', () => {
    expect(isStrongPassword('StrongPassword123!')).toBe(true);
    expect(isStrongPassword('password123')).toBe(false);
  });
});
