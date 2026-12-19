import {
  formatJalaliDate,
  formatToman,
  renderMailLayout,
  renderMailText,
  safeActionUrl,
  type MailContent,
} from './mail-format';
import type {
  MailTemplateData,
  MailTemplateName,
  RenderedMail,
} from './mail.types';

const STATUS_LABELS: Record<string, string> = {
  pending: 'در انتظار',
  accepted: 'پذیرفته شد',
  counter_proposed: 'پیشنهاد متقابل',
  payment_pending: 'در انتظار پرداخت',
  payment_submitted: 'در انتظار تأیید پرداخت',
  paid: 'پرداخت شد',
  completed: 'تکمیل شد',
  cancelled: 'لغو شد',
  disputed: 'در حال بررسی اختلاف',
  held: 'نگهداری شده',
  released: 'آزاد شد',
  refunded: 'بازپرداخت شد',
  approved: 'تأیید شد',
  processing: 'در حال پردازش',
  paid_out: 'پرداخت شد',
  rejected: 'رد شد',
  open: 'باز',
  resolved: 'بررسی شد',
  dismissed: 'رد شد',
};

function statusLabel(value: string | null | undefined): string {
  if (!value) return '';
  return STATUS_LABELS[value] || value;
}

function recipient(data: MailTemplateData): string {
  const name = data.recipientName?.trim();
  return name ? `${name} عزیز،` : 'کاربر گرامی،';
}

function action(data: MailTemplateData, fallbackLabel: string) {
  return {
    actionUrl: safeActionUrl(data.actionUrl || data.url),
    actionLabel: data.actionLabel || fallbackLabel,
  };
}

function rows(
  entries: Array<[string, string | null | undefined]>,
): Array<{ label: string; value: string }> {
  return entries
    .filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()))
    .map(([label, value]) => ({ label, value: value.trim() }));
}

function base(data: MailTemplateData): Pick<MailContent, 'intro'> {
  return { intro: recipient(data) };
}

function commonRows(data: MailTemplateData) {
  return rows([
    ['دوره', data.courseTitle],
    ['منبع', data.resourceTitle],
    ['طرف مقابل', data.counterpartName],
    ['زمان شروع', data.startTime ? formatJalaliDate(data.startTime) : null],
    ['زمان پایان', data.endTime ? formatJalaliDate(data.endTime) : null],
    ['وضعیت', statusLabel(data.status)],
    [
      'مبلغ',
      data.amountRials !== null && data.amountRials !== undefined
        ? formatToman(data.amountRials)
        : null,
    ],
    [
      'مبلغ بازپرداخت',
      data.refundRials !== null && data.refundRials !== undefined
        ? formatToman(data.refundRials)
        : null,
    ],
    ['شناسه', data.reference],
    ['دلیل', data.reason],
    ['توضیح', data.detail],
  ]);
}

function build(
  subject: string,
  heading: string,
  data: MailTemplateData,
  options: {
    paragraphs?: string[];
    rows?: Array<{ label: string; value: string }>;
    fallbackActionLabel: string;
    footerNote?: string;
  },
): Omit<RenderedMail, 'template'> {
  const content: MailContent = {
    preheader: subject,
    heading,
    ...base(data),
    paragraphs: options.paragraphs,
    rows: options.rows || commonRows(data),
    ...action(data, options.fallbackActionLabel),
    footerNote: options.footerNote,
    supportEmail: data.supportEmail,
    unsubscribeUrl: safeActionUrl(data.unsubscribeUrl),
  };
  return {
    subject,
    html: renderMailLayout(content),
    text: renderMailText(content),
  };
}

function renderTemplate(
  name: MailTemplateName,
  data: MailTemplateData,
): Omit<RenderedMail, 'template'> {
  switch (name) {
    case 'email-verification':
      return build(
        'تأیید نشانی ایمیل هم‌کلاس',
        'نشانی ایمیل خود را تأیید کنید',
        data,
        {
          paragraphs: [
            'برای فعال‌سازی حساب و ورود به هم‌کلاس، روی دکمه زیر بزنید.',
            'این لینک ۲۴ ساعت معتبر است. اگر این درخواست را شما نداده‌اید، این ایمیل را نادیده بگیرید.',
          ],
          fallbackActionLabel: 'تأیید ایمیل',
          footerNote: 'به دلایل امنیتی، لینک تأیید را با کسی به اشتراک نگذارید.',
        },
      );

    case 'password-reset':
      return build(
        'بازنشانی رمز عبور هم‌کلاس',
        'رمز عبور خود را بازنشانی کنید',
        data,
        {
          paragraphs: [
            'درخواست بازنشانی رمز عبور برای حساب شما ثبت شد.',
            'این لینک یک ساعت معتبر است و فقط یک بار استفاده می‌شود. اگر این درخواست را شما نداده‌اید، رمز فعلی شما امن است و نیازی به اقدام نیست.',
          ],
          fallbackActionLabel: 'تعیین رمز عبور جدید',
          footerNote: 'هرگز رمز عبور یا لینک بازنشانی را برای دیگران ارسال نکنید.',
        },
      );

    case 'booking-update':
      return build(
        data.status
          ? `به‌روزرسانی کلاس: ${statusLabel(data.status)}`
          : 'به‌روزرسانی درخواست کلاس',
        'وضعیت درخواست کلاس تغییر کرد',
        data,
        {
          paragraphs: [
            data.detail ||
              'وضعیت درخواست کلاس شما در هم‌کلاس به‌روزرسانی شد.',
            'برای مشاهده جزئیات و ادامه هماهنگی به داشبورد خود بروید.',
          ],
          fallbackActionLabel: 'مشاهده در داشبورد',
        },
      );

    case 'payment-receipt':
      return build(
        data.status === 'refunded' ? 'رسید بازپرداخت هم‌کلاس' : 'رسید پرداخت هم‌کلاس',
        data.status === 'refunded'
          ? 'بازپرداخت شما ثبت شد'
          : 'پرداخت شما با موفقیت ثبت شد',
        data,
        {
          paragraphs: [
            data.status === 'refunded'
              ? 'مبلغ بازپرداخت طبق سیاست لغو، به کیف پول/درگاه شما بازگردانده می‌شود.'
              : 'مبلغ پرداخت‌شده تا پایان کلاس نزد هم‌کلاس نگهداری می‌شود و سپس آزاد می‌گردد.',
          ],
          fallbackActionLabel: 'مشاهده پرداخت‌ها',
        },
      );

    case 'class-reminder':
      return build(
        'یادآوری کلاس هم‌کلاس',
        'کلاس شما نزدیک است',
        data,
        {
          paragraphs: [
            'این یادآوری برای کلاس پرداخت‌شده شما ارسال شده است.',
            'لطفاً چند دقیقه قبل از شروع در داشبورد حاضر باشید.',
          ],
          fallbackActionLabel: 'مشاهده کلاس',
        },
      );

    case 'booking-cancellation':
      return build(
        'لغو کلاس و بازپرداخت',
        'کلاس لغو شد',
        data,
        {
          paragraphs: [
            data.detail ||
              'کلاس شما لغو شد. مبلغ بازپرداخت بر اساس زمان لغو و سیاست هم‌کلاس محاسبه شده است.',
            'جزئیات مالی در داشبورد شما قابل مشاهده است.',
          ],
          fallbackActionLabel: 'مشاهده جزئیات',
        },
      );

    case 'session-update':
      return build(
        'به‌روزرسانی اطلاعات جلسه',
        'اطلاعات جلسه به‌روزرسانی شد',
        data,
        {
          paragraphs: [
            'مدرس اطلاعات جلسه را به‌روزرسانی کرد. برای دیدن لینک جلسه وارد داشبورد شوید.',
            'به دلایل امنیتی، لینک جلسه در ایمیل ارسال نمی‌شود.',
          ],
          rows: commonRows(data).filter((row) => row.label !== 'توضیح'),
          fallbackActionLabel: 'مشاهده کلاس',
        },
      );

    case 'payment-release':
      return build(
        'آزادسازی مبلغ کلاس',
        'سهم شما آزاد شد',
        data,
        {
          paragraphs: [
            'مبلغ مربوط به این کلاس/منبع پس از پایان مهلت نگهداری آزاد شد.',
          ],
          fallbackActionLabel: 'مشاهده مالی',
        },
      );

    case 'dispute-update':
      return build(
        'به‌روزرسانی اختلاف کلاس',
        'وضعیت اختلاف به‌روزرسانی شد',
        data,
        {
          paragraphs: [
            data.detail ||
              'اختلاف ثبت‌شده برای این کلاس در حال بررسی توسط تیم پشتیبانی است.',
            'نتیجه بررسی از همین مسیر به شما اطلاع داده می‌شود.',
          ],
          fallbackActionLabel: 'مشاهده وضعیت',
        },
      );

    case 'review-reminder':
      return build(
        'یادآوری ثبت نظر برای کلاس',
        'تجربه کلاس خود را ثبت کنید',
        data,
        {
          paragraphs: [
            'کلاس شما تکمیل شده است. اگر مایل باشید می‌توانید به مدرس امتیاز بدهید.',
            'این یادآوری اختیاری است و می‌توانید از دریافت آن در تنظیمات اعلان‌ها انصراف دهید.',
          ],
          rows: commonRows(data).filter(
            (row) => !['مبلغ', 'مبلغ بازپرداخت', 'شناسه'].includes(row.label),
          ),
          fallbackActionLabel: 'ثبت نظر',
          footerNote:
            'برای انصراف از یادآوری‌های اختیاری، تنظیمات اعلان‌های حساب خود را تغییر دهید.',
        },
      );

    case 'resource-delivery':
      return build(
        'منبع خریداری‌شده آماده است',
        'منبع شما آماده دانلود است',
        data,
        {
          paragraphs: [
            'پرداخت شما تأیید شد و دسترسی به منبع فعال است.',
            'برای دریافت فایل، وارد بخش خریدهای خود شوید. لینک دانلود کوتاه‌عمر است و در ایمیل قرار نمی‌گیرد.',
          ],
          fallbackActionLabel: 'مشاهده خریدها',
        },
      );

    case 'report-update':
      return build(
        'به‌روزرسانی گزارش تخلف',
        'گزارش شما ثبت یا بررسی شد',
        data,
        {
          paragraphs: [
            data.detail ||
              'گزارش شما دریافت شد. تیم بررسی، گزارش‌های دارای اولویت ایمنی را سریع‌تر بررسی می‌کند.',
            'برای حفظ محرمانگی، جزئیات بررسی دیگران در این ایمیل نمایش داده نمی‌شود.',
          ],
          rows: commonRows(data).filter(
            (row) => !['مبلغ', 'مبلغ بازپرداخت', 'طرف مقابل'].includes(row.label),
          ),
          fallbackActionLabel: 'مشاهده گزارش‌های من',
        },
      );

    case 'payout-update':
      return build(
        'به‌روزرسانی درخواست تسویه',
        'وضعیت تسویه حساب تغییر کرد',
        data,
        {
          paragraphs: [
            data.detail || 'وضعیت درخواست تسویه حساب شما به‌روزرسانی شد.',
            'جزئیات مالی در داشبورد مدرس قابل مشاهده است.',
          ],
          fallbackActionLabel: 'مشاهده تسویه‌ها',
        },
      );

    case 'security-alert':
      return build(
        'هشدار امنیتی حساب هم‌کلاس',
        'رویداد امنیتی در حساب شما',
        data,
        {
          paragraphs: [
            data.detail ||
              'یک رویداد امنیتی مرتبط با حساب شما ثبت شد. اگر آن را انجام نداده‌اید، فوراً رمز عبور را تغییر دهید.',
            'برای بررسی نشست‌های فعال و تنظیمات امنیتی وارد حساب شوید.',
          ],
          rows: commonRows(data).filter(
            (row) =>
              !['مبلغ', 'مبلغ بازپرداخت', 'دوره', 'منبع'].includes(row.label),
          ),
          fallbackActionLabel: 'بررسی امنیت حساب',
          footerNote:
            'این ایمیل امنیتی است و قابل لغو نیست. هرگز رمز یا کد یک‌بارمصرف را برای کسی ارسال نکنید.',
        },
      );

    default: {
      const exhaustive: never = name;
      throw new Error(`Unknown mail template: ${String(exhaustive)}`);
    }
  }
}

export function renderMailTemplate(
  name: MailTemplateName,
  data: MailTemplateData = {},
): RenderedMail {
  return { template: name, ...renderTemplate(name, data) };
}
