import {
  DEFAULT_SUPPORT_EMAIL,
  getSupportEmail,
  isEmailDeliveryConfigured,
  isEmailVerificationRequired,
} from './demo-flags';
import PublicConfigController from './public-config.controller';

describe('demo config flags', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('defaults the support email to yasal0140@gmail.com', () => {
    delete process.env.SUPPORT_EMAIL;
    expect(DEFAULT_SUPPORT_EMAIL).toBe('yasal0140@gmail.com');
    expect(getSupportEmail()).toBe('yasal0140@gmail.com');
  });

  it('falls back to the default when SUPPORT_EMAIL is blank', () => {
    process.env.SUPPORT_EMAIL = '   ';
    expect(getSupportEmail()).toBe(DEFAULT_SUPPORT_EMAIL);
  });

  it('uses a single trimmed SUPPORT_EMAIL value when configured', () => {
    process.env.SUPPORT_EMAIL = '  help@example.org  ';
    expect(getSupportEmail()).toBe('help@example.org');
  });

  it('exposes the configured support email in the public config', () => {
    delete process.env.SUPPORT_EMAIL;
    process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
    process.env.MAIL_TRANSPORT = 'console';
    const controller = new PublicConfigController();
    expect(controller.getPublicConfig()).toEqual({
      requireEmailVerification: false,
      emailDeliveryConfigured: false,
      supportEmail: DEFAULT_SUPPORT_EMAIL,
    });

    process.env.SUPPORT_EMAIL = 'help@example.org';
    expect(controller.getPublicConfig().supportEmail).toBe('help@example.org');
  });

  it('keeps the verification and delivery flags opt-in', () => {
    process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
    process.env.MAIL_TRANSPORT = 'console';
    expect(isEmailVerificationRequired()).toBe(false);
    expect(isEmailDeliveryConfigured()).toBe(false);
  });
});
