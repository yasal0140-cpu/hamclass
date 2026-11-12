export type PaymentProviderConfig = {
  merchantId: string;
  apiKey: string;
  sandbox: boolean;
  callbackUrl: string;
};

export type PaymentCreateInput = {
  amount: number; // in minor units (rials)
  currency: string; // IRR
  orderId: string; // internal reference
  description: string;
  callbackUrl: string;
  mobile?: string;
  email?: string;
};

export type PaymentCreateResult = {
  providerRef: string; // token/authority from provider
  redirectUrl: string; // URL to redirect user to
  rawResponse: unknown;
};

export type PaymentVerifyInput = {
  providerRef: string;
  amount: number;
};

export type PaymentVerifyResult = {
  verified: boolean;
  providerRef: string;
  amount: number;
  fee?: number;
  rawResponse: unknown;
};

export type PaymentRefundInput = {
  providerRef: string;
  amount: number;
  reason: string;
};

export type PaymentRefundResult = {
  refunded: boolean;
  providerRef: string;
  rawResponse: unknown;
};

export type PaymentStatusInput = {
  providerRef: string;
};

export type PaymentStatusResult = {
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  providerRef: string;
  amount: number;
  rawResponse: unknown;
};

export type PayoutInput = {
  amount: number;
  destination: {
    type: 'bank_card' | 'iban';
    value: string;
    name: string;
  };
  description: string;
};

export type PayoutResult = {
  providerRef: string;
  status: 'submitted' | 'pending' | 'paid' | 'failed';
  rawResponse: unknown;
};

export type ProviderError = {
  code: string;
  message: string;
  retryable: boolean;
  rawResponse: unknown;
};

export interface PaymentProvider {
  readonly name: string;
  readonly supportedCurrencies: string[];
  readonly maxAmount: number;
  readonly minAmount: number;

  createPayment(input: PaymentCreateInput): Promise<PaymentCreateResult>;
  verifyPayment(input: PaymentVerifyInput): Promise<PaymentVerifyResult>;
  refundPayment(input: PaymentRefundInput): Promise<PaymentRefundResult>;
  getPaymentStatus(input: PaymentStatusInput): Promise<PaymentStatusResult>;
  createPayout(input: PayoutInput): Promise<PayoutResult>;
  normalizeError(error: unknown): ProviderError;
}
