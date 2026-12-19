import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from './payment-provider.interface';
import { NextPayAdapter } from './nextpay.adapter';
import { FakePaymentAdapter } from './fake-payment.adapter';
import { ManualCardPaymentAdapter } from './manual-card-payment.adapter';

@Injectable()
export class PaymentProviderFactory {
  private readonly providers: Map<string, PaymentProvider> = new Map();

  constructor(
    private readonly configService: ConfigService,
    private readonly nextPayAdapter: NextPayAdapter,
    private readonly fakePaymentAdapter: FakePaymentAdapter,
    private readonly manualCardPaymentAdapter: ManualCardPaymentAdapter,
  ) {
    this.providers.set('nextpay', nextPayAdapter);
    this.providers.set('fake', fakePaymentAdapter);
    this.providers.set('manual_card', manualCardPaymentAdapter);
  }

  getProvider(name: string): PaymentProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new BadRequestException(`Unknown payment provider: ${name}`);
    }
    return provider;
  }

  getDefaultProvider(): PaymentProvider {
    const defaultProvider =
      this.configService.get<string>('DEFAULT_PAYMENT_PROVIDER') ?? 'fake';
    return this.getProvider(defaultProvider);
  }

  getAvailableProviders(): string[] {
    return Array.from(this.providers.keys());
  }
}
