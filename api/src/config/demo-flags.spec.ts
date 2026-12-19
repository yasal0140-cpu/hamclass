import {
  DEFAULT_CARD_HOLDER_NAME,
  DEFAULT_CARD_NUMBER,
  DEFAULT_SUPPORT_EMAIL,
  getCardHolderName,
  getCardNumber,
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
      cardNumber: DEFAULT_CARD_NUMBER,
      cardHolderName: DEFAULT_CARD_HOLDER_NAME,
    });

    process.env.SUPPORT_EMAIL = 'help@example.org';
    expect(controller.getPublicConfig().supportEmail).toBe('help@example.org');
  });

  it('defaults manual card details and falls back when blank', () => {
    delete process.env.CARD_NUMBER;
    delete process.env.CARD_HOLDER_NAME;
    expect(DEFAULT_CARD_NUMBER).toBe('6037 0000 0000 0000');
    expect(DEFAULT_CARD_HOLDER_NAME).toBe('[نام صاحب کارت]');
    expect(getCardNumber()).toBe(DEFAULT_CARD_NUMBER);
    expect(getCardHolderName()).toBe(DEFAULT_CARD_HOLDER_NAME);

    process.env.CARD_NUMBER = '   ';
    process.env.CARD_HOLDER_NAME = '  ';
    expect(getCardNumber()).toBe(DEFAULT_CARD_NUMBER);
    expect(getCardHolderName()).toBe(DEFAULT_CARD_HOLDER_NAME);
  });

  it('uses trimmed CARD_NUMBER and CARD_HOLDER_NAME values when configured', () => {
    process.env.CARD_NUMBER = ' 6104 3377 1234 5678 ';
    process.env.CARD_HOLDER_NAME = '  Hamclass Demo  ';
    const controller = new PublicConfigController();
    expect(getCardNumber()).toBe('6104 3377 1234 5678');
    expect(getCardHolderName()).toBe('Hamclass Demo');
    expect(controller.getPublicConfig()).toMatchObject({
      cardNumber: '6104 3377 1234 5678',
      cardHolderName: 'Hamclass Demo',
    });
  });

  it('keeps the verification and delivery flags opt-in', () => {
    process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
    process.env.MAIL_TRANSPORT = 'console';
    expect(isEmailVerificationRequired()).toBe(false);
    expect(isEmailDeliveryConfigured()).toBe(false);
  });
});
