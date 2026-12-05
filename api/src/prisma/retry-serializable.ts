/**
 * Retries Prisma transactions that PostgreSQL aborted with SQLSTATE 40001 or
 * 40P01 (surfaced by Prisma as P2034). Prisma reports both serialization
 * failures and deadlock/write conflicts with this code, including READ
 * COMMITTED transactions that deadlock on overlapping row locks. The retry
 * wraps the whole transaction so no partial work is reused.
 *
 * Only wrap transactions whose side effects are entirely inside the database.
 * A transaction that calls an external provider must not be retried blindly.
 */
const RETRYABLE_CODE = 'P2034';

export function isSerializableConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return (error as { code?: unknown }).code === RETRYABLE_CODE;
}

export async function retrySerializable<T>(
  operation: () => Promise<T>,
  { attempts = 5, baseDelayMs = 20, maxDelayMs = 200 } = {},
): Promise<T> {
  const budget = Math.max(1, attempts);
  let lastError: unknown;
  for (let attempt = 1; attempt <= budget; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= budget || !isSerializableConflict(error)) {
        throw error;
      }
      const ceiling = Math.min(baseDelayMs * 2 ** (attempt - 1), maxDelayMs);
      const delay = ceiling / 2 + Math.random() * (ceiling / 2);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
