import { BadRequestException } from '@nestjs/common';
import { PaymentProviderFactory } from './payment-provider.factory';
import { NextPayAdapter } from './nextpay.adapter';
import { FakePaymentAdapter } from './fake-payment.adapter';
import { ManualCardPaymentAdapter } from './manual-card-payment.adapter';

describe('PaymentProviderFactory', () => {
  const configService = {
    get: jest.fn((key: string) =>
      key === 'DEFAULT_PAYMENT_PROVIDER' ? 'fake' : undefined,
    ),
  } as any;

  const nextPayAdapter = {
    name: 'nextpay',
  } as unknown as NextPayAdapter;
  const fakePaymentAdapter = new FakePaymentAdapter();
  const manualCardPaymentAdapter = new ManualCardPaymentAdapter();

  const factory = new PaymentProviderFactory(
    configService,
    nextPayAdapter,
    fakePaymentAdapter,
    manualCardPaymentAdapter,
  );

  it('resolves registered providers by name', () => {
    expect(factory.getProvider('fake')).toBe(fakePaymentAdapter);
    expect(factory.getProvider('nextpay')).toBe(nextPayAdapter);
    expect(factory.getProvider('manual_card')).toBe(manualCardPaymentAdapter);
    expect(factory.getAvailableProviders()).toEqual(
      expect.arrayContaining(['fake', 'nextpay', 'manual_card']),
    );
  });

  it('rejects unknown providers', () => {
    expect(() => factory.getProvider('stripe')).toThrow(BadRequestException);
  });

  it('uses the configured default provider', () => {
    expect(factory.getDefaultProvider()).toBe(fakePaymentAdapter);
  });
});
