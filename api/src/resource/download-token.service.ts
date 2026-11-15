import { createHmac, timingSafeEqual } from 'crypto';
import { BadRequestException } from '@nestjs/common';

/**
 * Short-lived, single-purpose, buyer-only download tokens (phase 12 item 5).
 *
 * The token is an HMAC-SHA256 signature over a JSON payload containing the
 * entitlement/order IDs, a purpose tag, and an expiry timestamp (minutes).
 * Tokens are accepted only by the download route; the signed URL is never
 * stored or logged. Revocation is enforced at download time by checking the
 * entitlement/order state in the database, so takedowns and refunds invalidate
 * previously minted links.
 */
export const DOWNLOAD_TOKEN_PURPOSE = 'resource-download';
const DEFAULT_TTL_MINUTES = 10;
const MAX_TTL_MINUTES = 60;

export type DownloadTokenPayload = {
  purpose: typeof DOWNLOAD_TOKEN_PURPOSE;
  entitlementId: string;
  orderId: string;
  /** Optional: which clean file of the listing this link points at. */
  fileId?: string;
  exp: number; // epoch ms
};

function secret(): string {
  const configured =
    process.env.RESOURCE_DOWNLOAD_SECRET || process.env.JWT_SECRET;
  if (!configured || configured.length < 16) {
    throw new BadRequestException(
      'A download token secret (RESOURCE_DOWNLOAD_SECRET or JWT_SECRET) must be configured',
    );
  }
  return configured;
}

function encode(payload: DownloadTokenPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function sign(encoded: string): string {
  return createHmac('sha256', secret()).update(encoded).digest('base64url');
}

export function mintDownloadToken(
  payload: Omit<DownloadTokenPayload, 'purpose' | 'exp'>,
  ttlMinutes: number = DEFAULT_TTL_MINUTES,
): { token: string; expiresAt: Date } {
  if (
    !Number.isSafeInteger(ttlMinutes) ||
    ttlMinutes < 1 ||
    ttlMinutes > MAX_TTL_MINUTES
  ) {
    throw new BadRequestException(
      `Download link expiry must be between 1 and ${MAX_TTL_MINUTES} minutes`,
    );
  }
  const full: DownloadTokenPayload = {
    fileId: payload.fileId || undefined,
    purpose: DOWNLOAD_TOKEN_PURPOSE,
    ...payload,
    exp: Date.now() + ttlMinutes * 60_000,
  };
  const encoded = encode(full);
  return {
    token: `${encoded}.${sign(encoded)}`,
    expiresAt: new Date(full.exp),
  };
}

export function verifyDownloadToken(token: string): DownloadTokenPayload {
  const separator = token.lastIndexOf('.');
  if (separator <= 0) {
    throw new BadRequestException('Invalid download token');
  }
  const encoded = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = Buffer.from(sign(encoded));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new BadRequestException('Invalid download token');
  }
  let payload: DownloadTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException('Invalid download token');
  }
  if (payload.purpose !== DOWNLOAD_TOKEN_PURPOSE) {
    throw new BadRequestException('Invalid download token');
  }
  if (!payload.entitlementId || !payload.orderId) {
    throw new BadRequestException('Invalid download token');
  }
  return payload;
}

export function isTokenExpired(payload: DownloadTokenPayload): boolean {
  return payload.exp <= Date.now();
}
