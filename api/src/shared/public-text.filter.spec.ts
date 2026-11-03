import { containsProhibitedPublicText } from 'shared';

describe('containsProhibitedPublicText', () => {
  it('returns false for clean text', () => {
    expect(containsProhibitedPublicText('Calculus II tutoring')).toBe(false);
    expect(containsProhibitedPublicText('English conversation class')).toBe(
      false,
    );
    expect(containsProhibitedPublicText('Available on weekends')).toBe(false);
  });

  it('detects email addresses', () => {
    expect(containsProhibitedPublicText('Contact me at tutor@example.com')).toBe(
      true,
    );
    expect(
      containsProhibitedPublicText('Email: user.name@domain.co.uk'),
    ).toBe(true);
  });

  it('detects phone numbers including Persian digits', () => {
    expect(containsProhibitedPublicText('Call me at 09123456789')).toBe(true);
    expect(containsProhibitedPublicText('Phone: +98 912 345 6789')).toBe(
      true,
    );
    expect(containsProhibitedPublicText('تلفن: ۰۹۱۲۳۴۵۶۷۸۹')).toBe(true);
  });

  it('detects Telegram/WhatsApp/Instagram IDs', () => {
    expect(containsProhibitedPublicText('Telegram: @tutor123')).toBe(true);
    expect(containsProhibitedPublicText('WhatsApp @mytutor')).toBe(true);
    expect(containsProhibitedPublicText('DM me on Instagram @user')).toBe(true);
    expect(containsProhibitedPublicText('واتساپ ۰۹۱۲۳۴۵۶۷۸۹')).toBe(true);
    expect(containsProhibitedPublicText('تلگرام @username')).toBe(true);
  });

  it('detects pay-me-directly prompts', () => {
    expect(
      containsProhibitedPublicText('Pay me directly outside the platform'),
    ).toBe(true);
    expect(
      containsProhibitedPublicText('Direct payment to my card'),
    ).toBe(true);
    expect(
      containsProhibitedPublicText('پرداخت مستقیم به کارت'),
    ).toBe(true);
    expect(
      containsProhibitedPublicText('کارت به کارت 1234567890'),
    ).toBe(true);
  });
});
