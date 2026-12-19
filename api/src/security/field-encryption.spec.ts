import {
  decryptField,
  encryptField,
  getFieldEncryptionKey,
  isEncryptedField,
} from './field-encryption';

const KEY = Buffer.alloc(32, 7);

describe('field encryption', () => {
  it('round-trips a payout reference with AES-256-GCM', () => {
    const encrypted = encryptField('IR820540102680020817909002', KEY);
    expect(encrypted).toMatch(/^enc:v1:/);
    expect(encrypted).not.toContain('IR820540102680020817909002');
    expect(decryptField(encrypted, KEY)).toBe('IR820540102680020817909002');
  });

  it('uses a random IV so the same value encrypts differently', () => {
    const first = encryptField('same-reference', KEY);
    const second = encryptField('same-reference', KEY);
    expect(first).not.toBe(second);
    expect(decryptField(first, KEY)).toBe('same-reference');
    expect(decryptField(second, KEY)).toBe('same-reference');
  });

  it('rejects tampered ciphertext and the wrong key', () => {
    const encrypted = encryptField('sensitive-reference', KEY);
    // The final base64url character carries unused padding bits, so changing
    // it can decode to the same bytes. Tamper the character before it instead,
    // which always flips meaningful ciphertext/auth-tag bits.
    const index = encrypted.length - 2;
    const tampered = `${encrypted.slice(0, index)}${
      encrypted[index] === 'A' ? 'B' : 'A'
    }${encrypted.slice(index + 1)}`;
    expect(tampered).not.toBe(encrypted);
    expect(() => decryptField(tampered, KEY)).toThrow();
    expect(() => decryptField(encrypted, Buffer.alloc(32, 8))).toThrow();
  });

  it('returns legacy plaintext unchanged', () => {
    expect(isEncryptedField('legacy-plaintext')).toBe(false);
    expect(decryptField('legacy-plaintext', KEY)).toBe('legacy-plaintext');
  });

  it('rejects a malformed encrypted value', () => {
    expect(() => decryptField('enc:v1:not-three-parts', KEY)).toThrow(
      'malformed',
    );
  });

  it('requires a 32-byte key from base64 or hex', () => {
    expect(
      getFieldEncryptionKey({
        FIELD_ENCRYPTION_KEY: KEY.toString('base64'),
      } as NodeJS.ProcessEnv),
    ).toEqual(KEY);
    expect(
      getFieldEncryptionKey({
        FIELD_ENCRYPTION_KEY: KEY.toString('hex'),
      } as NodeJS.ProcessEnv),
    ).toEqual(KEY);
    expect(() => getFieldEncryptionKey({} as NodeJS.ProcessEnv)).toThrow(
      'FIELD_ENCRYPTION_KEY is required',
    );
    expect(() =>
      getFieldEncryptionKey({
        FIELD_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64'),
      } as NodeJS.ProcessEnv),
    ).toThrow('32-byte');
  });
});
