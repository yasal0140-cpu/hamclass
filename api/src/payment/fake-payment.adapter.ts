import { BadRequestException, Injectable } from '@nestjs/common';
import {
  PaymentProvider,
  PaymentCreateInput,
  PaymentVerifyInput,
  PaymentRefundInput,
  PaymentStatusInput,
  PayoutInput,
  ProviderError,
} from './payment-provider.interface';

@Injectable()
export class FakePaymentAdapter implements PaymentProvider {
  readonly name = 'fake';
  readonly supportedCurrencies = ['IRR'];
  readonly maxAmount = 10_000_000_000; // 1B rials
  readonly minAmount = 1000; // 100 toman

  private payments = new Map<
    string,
    {
      amount: number;
      status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
      providerRef: string;
    }
  >();

  async createPayment(input: PaymentCreateInput) {
    this.validateAmount(input.amount);
    const providerRef = `fake_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    this.payments.set(providerRef, {
      amount: input.amount,
      status: 'pending',
      providerRef,
    });
    return {
      providerRef,
      redirectUrl: `http://localhost:3000/payment/fake/${providerRef}`,
      rawResponse: { providerRef },
    };
  }

  async verifyPayment(input: PaymentVerifyInput) {
    this.validateAmount(input.amount);
    const payment = this.payments.get(input.providerRef);
    if (!payment) {
      throw new BadRequestException('Payment not found');
    }
    if (payment.status === 'paid') {
      return {
        verified: true,
        providerRef: input.providerRef,
        amount: input.amount,
        fee: 0,
        rawResponse: { verified: true },
      };
    }
    return {
      verified: false,
      providerRef: input.providerRef,
      amount: input.amount,
      rawResponse: { verified: false },
    };
  }

  async refundPayment(input: PaymentRefundInput) {
    const payment = this.payments.get(input.providerRef);
    if (!payment) {
      throw new BadRequestException('Payment not found');
    }
    if (payment.status !== 'paid') {
      throw new BadRequestException('Only paid payments can be refunded');
    }
    payment.status = 'refunded';
    return {
      refunded: true,
      providerRef: input.providerRef,
      rawResponse: { refunded: true },
    };
  }

  async getPaymentStatus(input: PaymentStatusInput) {
    const payment = this.payments.get(input.providerRef);
    if (!payment) {
      return {
        status: 'pending' as const,
        providerRef: input.providerRef,
        amount: 0,
        rawResponse: null,
      };
    }
    return {
      status: payment.status,
      providerRef: input.providerRef,
      amount: payment.amount,
      rawResponse: payment,
    };
  }

  async createPayout(input: PayoutInput) {
    const providerRef = `payout_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    return {
      providerRef,
      status: 'paid' as const,
      rawResponse: { providerRef },
    };
  }

  normalizeError(error: unknown): ProviderError {
    return {
      code: 'FAKE_ERROR',
      message:
        error instanceof Error ? error.message : 'Unknown fake payment error',
      retryable: false,
      rawResponse: error,
    };
  }

  // Test helpers
  setPaymentStatus(
    providerRef: string,
    status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded',
  ) {
    const payment = this.payments.get(providerRef);
    if (payment) {
      payment.status = status;
    }
  }

  getPayment(providerRef: string) {
    return this.payments.get(providerRef);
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
