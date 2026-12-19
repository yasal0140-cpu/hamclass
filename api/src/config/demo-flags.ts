export const DEFAULT_SUPPORT_EMAIL = 'yasal0140@gmail.com';
export const DEFAULT_CARD_NUMBER = '6037 0000 0000 0000';
export const DEFAULT_CARD_HOLDER_NAME = '[نام صاحب کارت]';

/**
 * Demo/pilot flag: when false (the default), email ownership is not required
 * to sign in or transact. The verification API stays available for when the
 * flag is explicitly enabled.
 */
export function isEmailVerificationRequired(): boolean {
  return (
    (process.env.REQUIRE_EMAIL_VERIFICATION ?? '').trim().toLowerCase() ===
    'true'
  );
}

export function isEmailDeliveryConfigured(): boolean {
  if (process.env.MAIL_TRANSPORT !== 'smtp') return false;
  return Boolean(
    process.env.SMTP_URL || (process.env.SMTP_HOST && process.env.SMTP_PORT),
  );
}

export function getSupportEmail(): string {
  const configured = process.env.SUPPORT_EMAIL?.trim();
  return configured || DEFAULT_SUPPORT_EMAIL;
}

export function getCardNumber(): string {
  const configured = process.env.CARD_NUMBER?.trim();
  return configured || DEFAULT_CARD_NUMBER;
}

export function getCardHolderName(): string {
  const configured = process.env.CARD_HOLDER_NAME?.trim();
  return configured || DEFAULT_CARD_HOLDER_NAME;
}

export function treatEmailAsVerified(emailVerified: boolean): boolean {
  return !isEmailVerificationRequired() || emailVerified;
}
