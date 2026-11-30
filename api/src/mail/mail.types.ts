/**
 * Transactional email catalog.
 *
 * `essential` mail can never be disabled by a user preference (account,
 * security, payment, booking, resource, report and payout notices). Only
 * non-essential notices such as review reminders can be unsubscribed.
 */
export const MAIL_TEMPLATE_NAMES = [
  'email-verification',
  'password-reset',
  'booking-update',
  'payment-receipt',
  'class-reminder',
  'booking-cancellation',
  'session-update',
  'payment-release',
  'dispute-update',
  'review-reminder',
  'resource-delivery',
  'report-update',
  'payout-update',
  'security-alert',
] as const;

export type MailTemplateName = (typeof MAIL_TEMPLATE_NAMES)[number];

export type MailCategory =
  | 'account'
  | 'security'
  | 'booking'
  | 'payment'
  | 'reminder'
  | 'dispute'
  | 'review'
  | 'resource'
  | 'report'
  | 'payout';

export type MailTemplateMeta = {
  name: MailTemplateName;
  label: string;
  category: MailCategory;
  essential: boolean;
  description: string;
};

export const MAIL_TEMPLATES: Record<MailTemplateName, MailTemplateMeta> = {
  'email-verification': {
    name: 'email-verification',
    label: 'تأیید ایمیل',
    category: 'account',
    essential: true,
    description: 'لینک تأیید نشانی ایمیل پس از ثبت‌نام',
  },
  'password-reset': {
    name: 'password-reset',
    label: 'بازنشانی رمز عبور',
    category: 'security',
    essential: true,
    description: 'لینک بازنشانی رمز عبور',
  },
  'booking-update': {
    name: 'booking-update',
    label: 'به‌روزرسانی درخواست کلاس',
    category: 'booking',
    essential: true,
    description: 'درخواست جدید، پذیرش، پیشنهاد متقابل یا لغو',
  },
  'payment-receipt': {
    name: 'payment-receipt',
    label: 'رسید پرداخت',
    category: 'payment',
    essential: true,
    description: 'پرداخت موفق یا بازپرداخت برای کلاس و منبع',
  },
  'class-reminder': {
    name: 'class-reminder',
    label: 'یادآوری کلاس',
    category: 'reminder',
    essential: true,
    description: 'یادآوری زمان برگزاری کلاس پرداخت‌شده',
  },
  'booking-cancellation': {
    name: 'booking-cancellation',
    label: 'لغو و بازپرداخت',
    category: 'booking',
    essential: true,
    description: 'نتیجه لغو کلاس و مبلغ بازپرداخت',
  },
  'session-update': {
    name: 'session-update',
    label: 'به‌روزرسانی جلسه',
    category: 'booking',
    essential: true,
    description: 'اعلام به‌روزرسانی لینک/اطلاعات جلسه بدون افشای لینک',
  },
  'payment-release': {
    name: 'payment-release',
    label: 'آزادسازی مبلغ',
    category: 'payment',
    essential: true,
    description: 'آزادسازی سهم مدرس/فروشنده',
  },
  'dispute-update': {
    name: 'dispute-update',
    label: 'به‌روزرسانی اختلاف',
    category: 'dispute',
    essential: true,
    description: 'ثبت یا بررسی اختلاف کلاس',
  },
  'review-reminder': {
    name: 'review-reminder',
    label: 'یادآوری ثبت نظر',
    category: 'review',
    essential: false,
    description: 'یادآوری اختیاری برای امتیازدهی به کلاس',
  },
  'resource-delivery': {
    name: 'resource-delivery',
    label: 'تحویل منبع',
    category: 'resource',
    essential: true,
    description: 'آماده بودن منبع خریداری‌شده (بدون URL فایل)',
  },
  'report-update': {
    name: 'report-update',
    label: 'به‌روزرسانی گزارش',
    category: 'report',
    essential: true,
    description: 'دریافت یا بررسی گزارش تخلف',
  },
  'payout-update': {
    name: 'payout-update',
    label: 'به‌روزرسانی تسویه',
    category: 'payout',
    essential: true,
    description: 'وضعیت درخواست تسویه حساب',
  },
  'security-alert': {
    name: 'security-alert',
    label: 'هشدار امنیتی',
    category: 'security',
    essential: true,
    description: 'تغییر رمز، تعلیق حساب یا رویداد امنیتی',
  },
};

export type MailTemplateData = {
  recipientName?: string | null;
  /** Trusted application URL (dashboard/verification/reset). Never a file URL. */
  actionUrl?: string | null;
  actionLabel?: string | null;
  courseTitle?: string | null;
  resourceTitle?: string | null;
  counterpartName?: string | null;
  status?: string | null;
  detail?: string | null;
  reason?: string | null;
  reference?: string | null;
  startTime?: string | Date | null;
  endTime?: string | Date | null;
  amountRials?: number | null;
  refundRials?: number | null;
  supportEmail?: string | null;
  /** Signed link rendered only for optional (non-essential) categories. */
  unsubscribeUrl?: string | null;
  /** Development-only mail-catcher fields. Never rendered in the message. */
  token?: string | null;
  url?: string | null;
};

export type RenderedMail = {
  subject: string;
  html: string;
  text: string;
  template: MailTemplateName;
};

export function getMailTemplateMeta(name: string): MailTemplateMeta | null {
  return (MAIL_TEMPLATES as Record<string, MailTemplateMeta>)[name] ?? null;
}

export function isMailTemplateName(value: string): value is MailTemplateName {
  return Object.prototype.hasOwnProperty.call(MAIL_TEMPLATES, value);
}

export function isEssentialMail(name: MailTemplateName): boolean {
  return MAIL_TEMPLATES[name].essential;
}

export const MAIL_CATEGORY_LABELS: Record<MailCategory, string> = {
  account: 'حساب کاربری',
  security: 'امنیت',
  booking: 'رزرو کلاس',
  payment: 'پرداخت',
  reminder: 'یادآوری',
  dispute: 'اختلاف',
  review: 'نظر و امتیاز',
  resource: 'منابع آموزشی',
  report: 'گزارش‌ها',
  payout: 'تسویه مالی',
};

/**
 * A category is optional only when it contains at least one non-essential
 * template. Account/security/payment/booking categories can never be disabled.
 */
export function isOptionalMailCategory(category: string): boolean {
  return Object.values(MAIL_TEMPLATES).some(
    (template) => template.category === category && !template.essential,
  );
}

export function listMailCategories() {
  const categories = Array.from(
    new Set(Object.values(MAIL_TEMPLATES).map((template) => template.category)),
  );
  return categories.map((category) => ({
    category,
    label: MAIL_CATEGORY_LABELS[category],
    optional: isOptionalMailCategory(category),
    templates: Object.values(MAIL_TEMPLATES)
      .filter((template) => template.category === category)
      .map((template) => ({
        name: template.name,
        label: template.label,
        essential: template.essential,
      })),
  }));
}

