import {
  escapeHtml,
  formatJalaliDate,
  formatToman,
  safeActionUrl,
} from './mail-format';
import { renderMailTemplate } from './mail-templates';
import { MAIL_TEMPLATE_NAMES, MAIL_TEMPLATES } from './mail.types';

describe('mail formatting', () => {
  it('escapes HTML in every interpolated value', () => {
    expect(escapeHtml(`<script>"x"&'</script>`)).toBe(
      '&lt;script&gt;&quot;x&quot;&amp;&#39;&lt;/script&gt;',
    );
  });

  it('formats rials as toman with Persian digits', () => {
    const formatted = formatToman(1_200_000);
    expect(formatted).toContain('تومان');
    expect(formatted).toContain('۱۲۰');
  });

  it('formats instants in the Asia/Tehran time zone using the Persian calendar', () => {
    // 2026-11-24T20:30:00Z is after midnight in Tehran (2026-11-25).
    const formatted = formatJalaliDate('2026-11-24T20:30:00.000Z');
    expect(formatted).toContain('۱۴۰۵');
    expect(formatted).not.toContain('2026-11-24T20:30');
  });

  it('only accepts http(s) action URLs', () => {
    expect(safeActionUrl('javascript:alert(1)')).toBeNull();
    expect(safeActionUrl('data:text/html,hi')).toBeNull();
    expect(safeActionUrl('https://hamclass.example/dashboard')).toBe(
      'https://hamclass.example/dashboard',
    );
  });
});

describe('Persian transactional templates', () => {
  const data = {
    recipientName: 'کاربر <script>alert(1)</script>',
    actionUrl: 'https://hamclass.example/dashboard',
    courseTitle: 'ریاضی <b>عمومی</b>',
    counterpartName: 'علی رضایی',
    status: 'accepted',
    detail: 'جزئیات رویداد',
    reference: 'BK-1',
    startTime: '2026-11-25T08:30:00.000Z',
    endTime: '2026-11-25T10:00:00.000Z',
    amountRials: 1_200_000,
    refundRials: 600_000,
    supportEmail: 'support@hamclass.local',
  };

  it.each(MAIL_TEMPLATE_NAMES)('renders %s as RTL HTML and readable text', (name) => {
    const rendered = renderMailTemplate(name, data);
    expect(rendered.subject.length).toBeGreaterThan(0);
    expect(rendered.html).toContain('dir="rtl"');
    expect(rendered.html).toContain('هم‌کلاس');
    expect(rendered.text).toContain(rendered.subject === '' ? '' : 'هم‌کلاس');
    expect(rendered.html).not.toContain('<script>alert(1)</script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(rendered.html).toContain(
      'href="https://hamclass.example/dashboard"',
    );
  });

  it('never renders a javascript action link', () => {
    const rendered = renderMailTemplate('email-verification', {
      actionUrl: 'javascript:alert(document.cookie)',
    });
    expect(rendered.html).not.toContain('javascript:alert');
  });

  it('does not include file download URLs in resource delivery email', () => {
    const rendered = renderMailTemplate('resource-delivery', {
      ...data,
      actionUrl: 'https://hamclass.example/dashboard/purchases',
    });
    expect(rendered.html).not.toContain('/downloads/');
    expect(rendered.text).not.toContain('/downloads/');
  });

  it('renders a signed unsubscribe link only when supplied', () => {
    const withLink = renderMailTemplate('review-reminder', {
      ...data,
      unsubscribeUrl: 'https://hamclass.example/unsubscribe?token=signed',
    });
    expect(withLink.html).toContain(
      'href="https://hamclass.example/unsubscribe?token=signed"',
    );
    expect(withLink.text).toContain('لغو دریافت ایمیل‌های اختیاری');

    const withoutLink = renderMailTemplate('password-reset', data);
    expect(withoutLink.html).not.toContain('unsubscribe?token=');
    expect(withoutLink.text).not.toContain('لغو دریافت ایمیل‌های اختیاری');
  });

  it('falls back to the configured support email in mail footers', () => {
    const previous = process.env.SUPPORT_EMAIL;
    process.env.SUPPORT_EMAIL = 'help@example.org';
    try {
      const rendered = renderMailTemplate('password-reset', {});
      expect(rendered.html).toContain('mailto:help@example.org');
      expect(rendered.html).toContain('help@example.org');
      expect(rendered.text).toContain('پشتیبانی: help@example.org');
    } finally {
      if (previous === undefined) delete process.env.SUPPORT_EMAIL;
      else process.env.SUPPORT_EMAIL = previous;
    }
  });

  it('marks only review reminders as optional', () => {
    const optional = MAIL_TEMPLATE_NAMES.filter(
      (name) => !MAIL_TEMPLATES[name].essential,
    );
    expect(optional).toEqual(['review-reminder']);
  });
});
