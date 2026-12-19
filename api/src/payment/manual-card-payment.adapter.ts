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

/**
 * Manual card-to-card provider. No gateway is contacted: the learner transfers
 * the amount to the configured card, declares "I paid" (optionally with a
 * tracking code), and finance confirms or rejects the payment in the admin
 * panel. The adapter keeps the provider contract and issues a local reference.
 */
@Injectable()
export class ManualCardPaymentAdapter implements PaymentProvider {
  readonly name = 'manual_card';
  readonly supportedCurrencies = ['IRR'];
  readonly maxAmount = 10_000_000_000; // 1B rials
  readonly minAmount = 1000; // 100 toman

  async createPayment(input: PaymentCreateInput) {
    this.validateAmount(input.amount);
    const providerRef = `manual_card_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    return {
      providerRef,
      redirectUrl: '',
      rawResponse: { providerRef, method: 'manual_card' },
    };
  }

  async verifyPayment(input: PaymentVerifyInput) {
    this.validateAmount(input.amount);
    if (!input.providerRef?.startsWith('manual_card_')) {
      throw new BadRequestException('Manual card payment reference is invalid');
    }
    return {
      verified: true,
      providerRef: input.providerRef,
      amount: input.amount,
      fee: 0,
      rawResponse: { verified: true, method: 'manual_card' },
    };
  }

  async refundPayment(input: PaymentRefundInput) {
    if (!input.providerRef?.startsWith('manual_card_')) {
      throw new BadRequestException('Manual card payment reference is invalid');
    }
    return {
      refunded: true,
      providerRef: input.providerRef,
      rawResponse: { refunded: true, method: 'manual_card' },
    };
  }

  async getPaymentStatus(input: PaymentStatusInput) {
    return {
      status: 'pending' as const,
      providerRef: input.providerRef,
      amount: 0,
      rawResponse: { method: 'manual_card' },
    };
  }

  async createPayout(input: PayoutInput) {
    return {
      providerRef: `manual_payout_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      status: 'pending' as const,
      rawResponse: { method: 'manual_card', destination: input.destination.type },
    };
  }

  normalizeError(error: unknown): ProviderError {
    return {
      code: 'MANUAL_CARD_ERROR',
      message:
        error instanceof Error
          ? error.message
          : 'Unknown manual card payment error',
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
