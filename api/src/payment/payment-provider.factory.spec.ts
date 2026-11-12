import { BadRequestException } from '@nestjs/common';
import { PaymentProviderFactory } from './payment-provider.factory';
import { NextPayAdapter } from './nextpay.adapter';
import { FakePaymentAdapter } from './fake-payment.adapter';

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

  const factory = new PaymentProviderFactory(
    configService,
    nextPayAdapter,
    fakePaymentAdapter,
  );

  it('resolves registered providers by name', () => {
    expect(factory.getProvider('fake')).toBe(fakePaymentAdapter);
    expect(factory.getProvider('nextpay')).toBe(nextPayAdapter);
    expect(factory.getAvailableProviders()).toEqual(
      expect.arrayContaining(['fake', 'nextpay']),
    );
  });

  it('rejects unknown providers', () => {
    expect(() => factory.getProvider('stripe')).toThrow(BadRequestException);
  });

  it('uses the configured default provider', () => {
    expect(factory.getDefaultProvider()).toBe(fakePaymentAdapter);
  });
});
