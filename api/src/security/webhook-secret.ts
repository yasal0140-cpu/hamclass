import { timingSafeEqual } from 'crypto';

/**
 * Constant-time comparison against a shared secret from the environment.
 * Missing configuration fails closed: a webhook cannot be accepted until the
 * deployment explicitly provisions its secret.
 */
export function webhookSecretMatches(
  provided: string | undefined,
  envName: string,
): boolean {
  const expected = process.env[envName];
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
