import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import {
  PaymentProvider,
  PaymentCreateInput,
  PaymentVerifyInput,
  PaymentRefundInput,
  PaymentRefundResult,
  PaymentStatusInput,
  PayoutInput,
  PayoutResult,
  PaymentProviderConfig,
  ProviderError,
} from './payment-provider.interface';

interface NextPayRequestTokenResponse {
  code: number;
  message: string;
  trans_id?: string;
}

interface NextPayVerifyResponse {
  code: number;
  message: string;
  card_number?: string;
  fee?: number;
  card_hash?: string;
}

@Injectable()
export class NextPayAdapter implements PaymentProvider {
  private readonly logger = new Logger(NextPayAdapter.name);
  private readonly config: PaymentProviderConfig;
  private readonly baseUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.config = {
      merchantId: configService.get<string>('NEXTPAY_MERCHANT_ID') ?? '',
      apiKey: configService.get<string>('NEXTPAY_API_KEY') ?? '',
      sandbox: configService.get<string>('NEXTPAY_SANDBOX') !== 'false',
      callbackUrl: configService.get<string>('NEXTPAY_CALLBACK_URL') ?? '',
    };
    this.baseUrl = this.config.sandbox
      ? 'https://api.sandbox.nextpay.org/v1'
      : 'https://api.nextpay.org/v1';

    if (!this.config.merchantId || !this.config.apiKey) {
      this.logger.warn(
        'NextPay credentials not configured. Adapter will not work.',
      );
    }
  }

  readonly name = 'nextpay';
  readonly supportedCurrencies = ['IRR'];
  readonly maxAmount = 500_000_000; // 50M toman = 500M rials
  readonly minAmount = 10_000; // 1000 toman = 10000 rials

  async createPayment(input: PaymentCreateInput) {
    this.validateAmount(input.amount);

    const payload = {
      api_key: this.config.apiKey,
      amount: input.amount,
      order_id: input.orderId,
      callback_url: input.callbackUrl,
      description: input.description,
      mobile: input.mobile,
      email: input.email,
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post<NextPayRequestTokenResponse>(
          `${this.baseUrl}/payment/request`,
          payload,
          { headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const data = response.data;
      if (data.code !== 0 || !data.trans_id) {
        throw this.normalizeError(data);
      }

      return {
        providerRef: data.trans_id,
        redirectUrl: `${this.baseUrl.replace('/v1', '')}/payment/${data.trans_id}`,
        rawResponse: data,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      this.logger.error('NextPay createPayment failed', error);
      throw new BadRequestException('Payment gateway unavailable');
    }
  }

  async verifyPayment(input: PaymentVerifyInput) {
    this.validateAmount(input.amount);

    const payload = {
      api_key: this.config.apiKey,
      amount: input.amount,
      trans_id: input.providerRef,
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post<NextPayVerifyResponse>(
          `${this.baseUrl}/payment/verify`,
          payload,
          { headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const data = response.data;
      if (data.code !== 0) {
        return {
          verified: false,
          providerRef: input.providerRef,
          amount: input.amount,
          rawResponse: data,
        };
      }

      return {
        verified: true,
        providerRef: input.providerRef,
        amount: input.amount,
        fee: data.fee ?? 0,
        rawResponse: data,
      };
    } catch (error) {
      this.logger.error('NextPay verifyPayment failed', error);
      throw new BadRequestException('Payment verification failed');
    }
  }

  async refundPayment(input: PaymentRefundInput): Promise<PaymentRefundResult> {
    // NextPay doesn't have a direct refund API in standard integration
    // Refunds are typically handled through the merchant panel
    this.logger.warn(
      'NextPay refund requested - manual processing required',
      input,
    );
    throw new BadRequestException(
      'NextPay refunds require manual processing via merchant panel',
    );
  }

  async getPaymentStatus(input: PaymentStatusInput) {
    // Use verify endpoint to check status
    try {
      const result = await this.verifyPayment({
        providerRef: input.providerRef,
        amount: 0, // amount not needed for status check if we had a dedicated endpoint
      });

      return {
        status: result.verified ? ('paid' as const) : ('pending' as const),
        providerRef: input.providerRef,
        amount: result.amount,
        rawResponse: result.rawResponse,
      };
    } catch {
      return {
        status: 'pending' as const,
        providerRef: input.providerRef,
        amount: 0,
        rawResponse: null,
      };
    }
  }

  async createPayout(input: PayoutInput): Promise<PayoutResult> {
    // NextPay doesn't support payouts via API
    this.logger.warn('NextPay payout requested - not supported via API', input);
    throw new BadRequestException('Payouts not supported via NextPay API');
  }

  normalizeError(error: unknown): ProviderError {
    if (error && typeof error === 'object' && 'code' in error) {
      const err = error as { code: number; message: string };
      const retryable = [10, 11, 12, 99].includes(err.code); // timeout, network, etc.
      return {
        code: `NEXTPAY_${err.code}`,
        message: err.message,
        retryable,
        rawResponse: error,
      };
    }
    return {
      code: 'NEXTPAY_UNKNOWN',
      message: error instanceof Error ? error.message : 'Unknown NextPay error',
      retryable: false,
      rawResponse: error,
    };
  }

  private validateAmount(amount: number) {
    if (
      !Number.isSafeInteger(amount) ||
      amount < this.minAmount ||
      amount > this.maxAmount
    ) {
      throw new BadRequestException(
        `Amount must be between ${this.minAmount} and ${this.maxAmount} rials`,
      );
    }
  }
}
