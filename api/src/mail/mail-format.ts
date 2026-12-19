import { getSupportEmail } from '../config/demo-flags';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

/** All amounts are stored in rials; users see toman (1 toman = 10 rials). */
export function formatToman(rials: number | null | undefined): string {
  if (rials === null || rials === undefined || !Number.isFinite(rials)) {
    return '';
  }
  const toman = Math.round(rials / 10);
  return `${new Intl.NumberFormat('fa-IR').format(toman)} تومان`;
}

/**
 * Persian (Jalali) date/time in Asia/Tehran. Email templates never show raw
 * UTC ISO timestamps, which are hard to read for Persian users.
 */
export function formatJalaliDate(
  input: string | Date | null | undefined,
): string {
  if (!input) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function safeActionUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export type MailContent = {
  preheader?: string;
  heading: string;
  intro?: string;
  paragraphs?: string[];
  rows?: Array<{ label: string; value: string }>;
  actionUrl?: string | null;
  actionLabel?: string | null;
  footerNote?: string;
  supportEmail?: string | null;
  unsubscribeUrl?: string | null;
};

function buttonHtml(url: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="border-radius:10px;background:#3730a3"><a href="${escapeHtml(
    url,
  )}" style="display:inline-block;padding:12px 22px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px">${escapeHtml(
    label,
  )}</a></td></tr></table>`;
}

export function renderMailLayout(content: MailContent): string {
  const support = content.supportEmail || getSupportEmail();
  const preheader = content.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(
        content.preheader,
      )}</div>`
    : '';
  const paragraphs = (content.paragraphs || [])
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;line-height:1.9">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
  const contentRows = content.rows || [];
  const rows = contentRows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-collapse:collapse">${contentRows
        .map(
          (row) =>
            `<tr><td style="padding:8px 0;color:#52525b;font-size:14px;vertical-align:top">${escapeHtml(
              row.label,
            )}</td><td style="padding:8px 0;color:#18181b;font-size:14px;font-weight:600;vertical-align:top">${escapeHtml(
              row.value,
            )}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const action =
    content.actionUrl && content.actionLabel
      ? buttonHtml(content.actionUrl, content.actionLabel)
      : '';
  const footer = content.footerNote
    ? `<p style="margin:0 0 8px;color:#71717a;font-size:12px;line-height:1.8">${escapeHtml(
        content.footerNote,
      )}</p>`
    : '';
  const unsubscribe = content.unsubscribeUrl
    ? `<p style="margin:0 0 8px;color:#71717a;font-size:12px;line-height:1.8">این ایمیل اختیاری است. <a href="${escapeHtml(
        content.unsubscribeUrl,
      )}" style="color:#3730a3">لغو دریافت ایمیل‌های اختیاری</a></p>`
    : '';

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(content.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Tahoma,'Segoe UI',sans-serif;direction:rtl">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;padding:28px">
<tr><td>
<div style="font-size:13px;font-weight:700;color:#3730a3;margin-bottom:18px">هم‌کلاس</div>
<h1 style="margin:0 0 16px;font-size:21px;line-height:1.6;color:#18181b">${escapeHtml(
    content.heading,
  )}</h1>
${content.intro ? `<p style="margin:0 0 14px;line-height:1.9">${escapeHtml(content.intro)}</p>` : ''}
${paragraphs}
${rows}
${action}
<hr style="border:0;border-top:1px solid #e4e4e7;margin:24px 0 16px">
${footer}
${unsubscribe}
<p style="margin:0;color:#71717a;font-size:12px;line-height:1.8">این ایمیل توسط سامانه هم‌کلاس ارسال شده است. برای پشتیبانی به <a href="mailto:${escapeHtml(
    support,
  )}" style="color:#3730a3">${escapeHtml(support)}</a> بنویسید.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function renderMailText(content: MailContent): string {
  const lines: string[] = ['هم‌کلاس', '', content.heading];
  if (content.intro) lines.push('', content.intro);
  for (const paragraph of content.paragraphs || []) lines.push('', paragraph);
  if ((content.rows || []).length) {
    lines.push('');
    for (const row of content.rows || []) {
      lines.push(`${row.label}: ${row.value}`);
    }
  }
  if (content.actionUrl && content.actionLabel) {
    lines.push('', `${content.actionLabel}: ${content.actionUrl}`);
  }
  if (content.footerNote) lines.push('', content.footerNote);
  if (content.unsubscribeUrl) {
    lines.push('', `لغو دریافت ایمیل‌های اختیاری: ${content.unsubscribeUrl}`);
  }
  lines.push(
    '',
    `پشتیبانی: ${content.supportEmail || getSupportEmail()}`,
    'این ایمیل توسط سامانه هم‌کلاس ارسال شده است.',
  );
  return lines.join('\n');
}
