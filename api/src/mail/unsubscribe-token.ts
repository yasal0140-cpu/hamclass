import { createHmac, timingSafeEqual } from 'crypto';

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type UnsubscribePayload = {
  userId: string;
  category: string;
  exp: number;
};

function signingSecret(): string {
  const secret =
    process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.JWT_SECRET || '';
  if (!secret) {
    throw new Error(
      'EMAIL_UNSUBSCRIBE_SECRET or JWT_SECRET is required to sign unsubscribe links',
    );
  }
  return secret;
}

function sign(value: string): string {
  return createHmac('sha256', signingSecret()).update(value).digest('base64url');
}

export function createUnsubscribeToken(
  userId: string,
  category: string,
  now = Date.now(),
): string {
  const payload: UnsubscribePayload = {
    userId,
    category,
    exp: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${sign(encoded)}`;
}

export function verifyUnsubscribeToken(
  token: string | null | undefined,
  now = Date.now(),
): UnsubscribePayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = sign(encoded);
  const provided = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (provided.length !== wanted.length || !timingSafeEqual(provided, wanted)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<UnsubscribePayload>;
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.category !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      category: payload.category,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function unsubscribeTokenTtlMs(): number {
  return TOKEN_TTL_MS;
}
