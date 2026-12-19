import { apiBase } from './api-url';

export type PublicConfig = {
  requireEmailVerification: boolean;
  emailDeliveryConfigured: boolean;
  supportEmail: string;
  cardNumber: string;
  cardHolderName: string;
};

export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  requireEmailVerification: false,
  emailDeliveryConfigured: false,
  supportEmail: 'yasal0140@gmail.com',
  cardNumber: '6037 0000 0000 0000',
  cardHolderName: '[نام صاحب کارت]',
};

declare global {
  // eslint-disable-next-line no-var
  var __hamclassPublicConfig: PublicConfig | undefined;
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  if (typeof window !== 'undefined' && globalThis.__hamclassPublicConfig) {
    return globalThis.__hamclassPublicConfig;
  }
  try {
    const response = await fetch(`${apiBase()}/api/v1/config/public`);
    if (!response.ok) return DEFAULT_PUBLIC_CONFIG;
    const body = (await response.json()) as Partial<PublicConfig>;
    const config: PublicConfig = {
      requireEmailVerification: Boolean(body.requireEmailVerification),
      emailDeliveryConfigured: Boolean(body.emailDeliveryConfigured),
      supportEmail:
        typeof body.supportEmail === 'string' && body.supportEmail.trim()
          ? body.supportEmail
          : DEFAULT_PUBLIC_CONFIG.supportEmail,
      cardNumber:
        typeof body.cardNumber === 'string' && body.cardNumber.trim()
          ? body.cardNumber
          : DEFAULT_PUBLIC_CONFIG.cardNumber,
      cardHolderName:
        typeof body.cardHolderName === 'string' && body.cardHolderName.trim()
          ? body.cardHolderName
          : DEFAULT_PUBLIC_CONFIG.cardHolderName,
    };
    if (typeof window !== 'undefined') {
      globalThis.__hamclassPublicConfig = config;
    }
    return config;
  } catch {
    return DEFAULT_PUBLIC_CONFIG;
  }
}
