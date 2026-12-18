export const DEFAULT_SUPPORT_EMAIL = 'yasal0140@gmail.com';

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

export function treatEmailAsVerified(emailVerified: boolean): boolean {
  return !isEmailVerificationRequired() || emailVerified;
}
