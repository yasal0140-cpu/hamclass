import { BadRequestException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { NextPayAdapter } from './nextpay.adapter';

const configService = {
  get: jest.fn((key: string) => {
    switch (key) {
      case 'NEXTPAY_MERCHANT_ID':
        return 'merchant-1';
      case 'NEXTPAY_API_KEY':
        return 'api-key-1';
      case 'NEXTPAY_SANDBOX':
        return 'true';
      case 'NEXTPAY_CALLBACK_URL':
        return 'https://example.com/callback';
      default:
        return undefined;
    }
  }),
} as any;

function createAdapter(httpPost: jest.Mock) {
  const httpService = { post: httpPost } as any;
  return new NextPayAdapter(httpService, configService);
}

describe('NextPayAdapter', () => {
  it('creates a payment and returns the provider reference and redirect URL', async () => {
    const httpPost = jest.fn().mockReturnValue(
      of({
        data: { code: 0, message: 'OK', trans_id: 'trans-1' },
      }),
    );
    const adapter = createAdapter(httpPost);

    const result = await adapter.createPayment({
      amount: 100_000,
      currency: 'IRR',
      orderId: 'order-1',
      description: 'Class payment',
      callbackUrl: 'https://example.com/callback',
    });

    expect(result.providerRef).toBe('trans-1');
    expect(result.redirectUrl).toContain('trans-1');
    expect(httpPost).toHaveBeenCalledWith(
      expect.stringContaining('/payment/request'),
      expect.objectContaining({ api_key: 'api-key-1', amount: 100_000 }),
      expect.anything(),
    );
  });

  it('normalizes provider rejections on create', async () => {
    const httpPost = jest.fn().mockReturnValue(
      of({
        data: { code: -1, message: 'amount is not valid' },
      }),
    );
    const adapter = createAdapter(httpPost);

    await expect(
      adapter.createPayment({
        amount: 100_000,
        currency: 'IRR',
        orderId: 'order-1',
        description: 'Class payment',
        callbackUrl: 'https://example.com/callback',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects amounts outside provider bounds', async () => {
    const adapter = createAdapter(jest.fn());
    await expect(
      adapter.createPayment({
        amount: 500,
        currency: 'IRR',
        orderId: 'order-1',
        description: 'Class payment',
        callbackUrl: 'https://example.com/callback',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('verifies a payment server-side and reports the processor fee', async () => {
    const httpPost = jest.fn().mockReturnValue(
      of({
        data: { code: 0, message: 'verified', fee: 3000 },
      }),
    );
    const adapter = createAdapter(httpPost);

    const result = await adapter.verifyPayment({
      providerRef: 'trans-1',
      amount: 100_000,
    });

    expect(result.verified).toBe(true);
    expect(result.fee).toBe(3000);
  });

  it('returns verified=false when the provider rejects verification', async () => {
    const httpPost = jest.fn().mockReturnValue(
      of({
        data: { code: -50, message: 'unpaid' },
      }),
    );
    const adapter = createAdapter(httpPost);

    const result = await adapter.verifyPayment({
      providerRef: 'trans-1',
      amount: 100_000,
    });

    expect(result.verified).toBe(false);
  });

  it('surfaces network outages as gateway unavailability', async () => {
    const httpPost = jest
      .fn()
      .mockReturnValue(throwError(() => new Error('timeout')));
    const adapter = createAdapter(httpPost);

    await expect(
      adapter.createPayment({
        amount: 100_000,
        currency: 'IRR',
        orderId: 'order-1',
        description: 'Class payment',
        callbackUrl: 'https://example.com/callback',
      }),
    ).rejects.toThrow('Payment gateway unavailable');
  });

  it('requires manual processing for refunds and does not support payouts', async () => {
    const adapter = createAdapter(jest.fn());

    await expect(
      adapter.refundPayment({
        providerRef: 'trans-1',
        amount: 100_000,
        reason: 'cancellation',
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      adapter.createPayout({
        amount: 100_000,
        destination: { type: 'iban', value: 'IR', name: 'tutor' },
        description: 'payout',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('maps provider error codes to normalized retryable errors', () => {
    const adapter = createAdapter(jest.fn());

    expect(
      adapter.normalizeError({ code: 10, message: 'timeout' }),
    ).toMatchObject({
      code: 'NEXTPAY_10',
      retryable: true,
    });
    expect(
      adapter.normalizeError({ code: -1, message: 'bad request' }),
    ).toMatchObject({
      code: 'NEXTPAY_-1',
      retryable: false,
    });
    expect(adapter.normalizeError(new Error('boom'))).toMatchObject({
      code: 'NEXTPAY_UNKNOWN',
      message: 'boom',
      retryable: false,
    });
  });
});
