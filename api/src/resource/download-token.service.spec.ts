import { BadRequestException } from '@nestjs/common';
import {
  DOWNLOAD_TOKEN_PURPOSE,
  isTokenExpired,
  mintDownloadToken,
  verifyDownloadToken,
} from './download-token.service';

describe('download token service', () => {
  const payload = { entitlementId: 'ent-1', orderId: 'order-1' };

  beforeAll(() => {
    process.env.RESOURCE_DOWNLOAD_SECRET = 'test-download-secret-0123456789';
  });

  it('round-trips a minted token', () => {
    const { token, expiresAt } = mintDownloadToken(payload, 10);
    const verified = verifyDownloadToken(token);
    expect(verified).toMatchObject({
      purpose: DOWNLOAD_TOKEN_PURPOSE,
      entitlementId: 'ent-1',
      orderId: 'order-1',
    });
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects tampered signatures and wrong purposes', () => {
    const { token } = mintDownloadToken(payload, 5);
    const [encoded, signature] = token.split('.');
    const tampered = `${Buffer.from(
      JSON.stringify({ ...payload, orderId: 'order-2' }),
    ).toString('base64url')}.${signature}`;
    expect(() => verifyDownloadToken(tampered)).toThrow(BadRequestException);
    expect(() => verifyDownloadToken('not-a-token')).toThrow(
      BadRequestException,
    );
    const wrongPurpose = `${Buffer.from(
      JSON.stringify({ ...payload, purpose: 'other', exp: Date.now() + 1000 }),
    ).toString('base64url')}.${signature}`;
    expect(() => verifyDownloadToken(wrongPurpose)).toThrow(
      BadRequestException,
    );
    void encoded;
  });

  it('enforces the 1-60 minute TTL bounds', () => {
    expect(() => mintDownloadToken(payload, 0)).toThrow(BadRequestException);
    expect(() => mintDownloadToken(payload, 61)).toThrow(BadRequestException);
    expect(() => mintDownloadToken(payload, 60)).not.toThrow();
  });

  it('detects expired tokens only by expiry time', () => {
    const { token } = mintDownloadToken(payload, 1);
    expect(isTokenExpired(verifyDownloadToken(token))).toBe(false);
    const expired = verifyDownloadToken(token);
    expect(
      isTokenExpired({ ...expired, exp: Date.now() - 1 }),
    ).toBe(true);
  });
});
