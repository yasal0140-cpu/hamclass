import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * Application-level encryption for sensitive fields that must remain readable
 * by the API (for example a payout account reference shown to its owner or a
 * finance operator). It is not a substitute for database/disk encryption: it
 * keeps plaintext out of database dumps, backups, and casual SQL access.
 *
 * Format: `enc:v1:<iv>.<authTag>.<ciphertext>` (base64url segments).
 * Values without the prefix are legacy plaintext and are returned unchanged so
 * existing rows keep working; new writes always use the prefix.
 */
export const ENCRYPTED_FIELD_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_BYTES = 32;
const AAD = Buffer.from('payout-account.reference', 'utf8');

function parseKey(raw: string | undefined): Buffer {
  const value = raw?.trim();
  if (!value) {
    throw new Error(
      'FIELD_ENCRYPTION_KEY is required to encrypt or decrypt sensitive fields',
    );
  }
  const key = /^[0-9a-f]{64}$/i.test(value)
    ? Buffer.from(value, 'hex')
    : Buffer.from(value, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(
      'FIELD_ENCRYPTION_KEY must be a 32-byte value encoded as base64 or 64 hex characters',
    );
  }
  return key;
}

export function getFieldEncryptionKey(
  env: NodeJS.ProcessEnv = process.env,
): Buffer {
  return parseKey(env.FIELD_ENCRYPTION_KEY);
}

export function isEncryptedField(value: string): boolean {
  return value.startsWith(ENCRYPTED_FIELD_PREFIX);
}

export function encryptField(
  plaintext: string,
  key: Buffer = getFieldEncryptionKey(),
): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTED_FIELD_PREFIX}${iv.toString('base64url')}.${authTag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptField(
  value: string,
  key: Buffer = getFieldEncryptionKey(),
): string {
  if (!isEncryptedField(value)) {
    // Legacy plaintext written before field encryption was enabled.
    return value;
  }

  const parts = value.slice(ENCRYPTED_FIELD_PREFIX.length).split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error('Encrypted field is malformed');
  }
  const [ivPart, tagPart, ciphertextPart] = parts;
  const iv = Buffer.from(ivPart, 'base64url');
  const authTag = Buffer.from(tagPart, 'base64url');
  const ciphertext = Buffer.from(ciphertextPart, 'base64url');
  if (iv.length !== IV_BYTES || authTag.length !== 16) {
    throw new Error('Encrypted field is malformed');
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
}
