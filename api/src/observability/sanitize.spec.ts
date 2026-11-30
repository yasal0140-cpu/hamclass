import { safeOperationalError, sanitizeOperationalText } from './sanitize';

describe('operational sanitizer', () => {
  it('redacts emails, URLs and bearer credentials', () => {
    const result = sanitizeOperationalText(
      'send to Learner@Example.com via https://api.example.com/session?token=abc with Bearer secret-token-12345678',
    );

    expect(result).toContain('[email]');
    expect(result).toContain('[url]');
    expect(result).toContain('Bearer [redacted]');
    expect(result).not.toMatch(/Learner|Example|https?:|secret-token/);
  });

  it('redacts password/token pairs, cards, IBANs and long tokens', () => {
    const result = sanitizeOperationalText(
      'password=hunter2 token: abcdef123456 card 4111 1111 1111 1111 iban IR062960000000100324200001 jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456',
    );

    expect(result).not.toContain('hunter2');
    expect(result).not.toContain('abcdef123456');
    expect(result).not.toContain('4111');
    expect(result).not.toContain('IR062960');
    expect(result).not.toContain('eyJhbGci');
    expect(result).toContain('[card]');
    expect(result).toContain('[iban]');
    expect(result).toContain('[token]');
  });

  it('truncates long messages and handles non-string input', () => {
    expect(sanitizeOperationalText('x'.repeat(500), 40)).toHaveLength(40);
    expect(sanitizeOperationalText(null)).toBe('');
    expect(sanitizeOperationalText(undefined)).toBe('');
    expect(sanitizeOperationalText('   ')).toBe('');
  });

  it('summarizes errors without leaking their message secrets', () => {
    const error = new Error(
      'connect failed for learner@example.com token=abc123',
    );
    const summary = safeOperationalError(error);

    expect(summary).toContain('Error:');
    expect(summary).toContain('[email]');
    expect(summary).not.toContain('learner@example.com');
    expect(summary).not.toContain('abc123');
  });
});
