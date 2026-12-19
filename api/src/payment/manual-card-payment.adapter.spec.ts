import { BadRequestException } from '@nestjs/common';
import { ManualCardPaymentAdapter } from './manual-card-payment.adapter';

describe('ManualCardPaymentAdapter', () => {
  const adapter = new ManualCardPaymentAdapter();

  it('exposes the manual_card provider contract', () => {
    expect(adapter.name).toBe('manual_card');
    expect(adapter.supportedCurrencies).toEqual(['IRR']);
  });

  it('creates a local provider reference without redirecting', async () => {
    const created = await adapter.createPayment({
      amount: 300000,
      currency: 'IRR',
      orderId: 'booking-1',
      description: 'Class payment',
      callbackUrl: 'http://localhost:3001/api/v1/payments/webhook',
    });
    expect(created.providerRef).toMatch(/^manual_card_/);
    expect(created.redirectUrl).toBe('');
    expect(created.rawResponse).toMatchObject({
      providerRef: created.providerRef,
      method: 'manual_card',
    });
  });

  it('rejects non-integer or out-of-range amounts', async () => {
    const base = {
      currency: 'IRR',
      orderId: 'booking-1',
      description: 'Class payment',
      callbackUrl: 'http://localhost:3001/api/v1/payments/webhook',
    };
    await expect(
      adapter.createPayment({ ...base, amount: 0 }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      adapter.createPayment({ ...base, amount: 1000.5 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('verifies only manual_card references and supports refund/status/payout', async () => {
    const providerRef = 'manual_card_123_abc';
    await expect(
      adapter.verifyPayment({ providerRef, amount: 300000 }),
    ).resolves.toMatchObject({
      verified: true,
      providerRef,
      amount: 300000,
      fee: 0,
    });
    await expect(
      adapter.verifyPayment({ providerRef: 'fake_123', amount: 300000 }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      adapter.refundPayment({
        providerRef,
        amount: 300000,
        reason: 'finance refund',
      }),
    ).resolves.toMatchObject({ refunded: true, providerRef });
    await expect(adapter.getPaymentStatus({ providerRef })).resolves.toMatchObject({
      status: 'pending',
      providerRef,
    });
    await expect(
      adapter.createPayout({
        amount: 264000,
        destination: { type: 'bank_card', value: '6037', name: 'Tutor' },
        description: 'payout',
      }),
    ).resolves.toMatchObject({ status: 'pending' });
  });

  it('normalizes errors without leaking provider data', () => {
    expect(adapter.normalizeError(new Error('boom'))).toMatchObject({
      code: 'MANUAL_CARD_ERROR',
      message: 'boom',
      retryable: false,
    });
    expect(adapter.normalizeError('raw')).toMatchObject({
      code: 'MANUAL_CARD_ERROR',
      retryable: false,
    });
  });
});
