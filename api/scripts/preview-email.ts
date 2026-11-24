/**
 * Renders every transactional email to api/email-previews/*.html.
 *
 * Usage:
 *   pnpm --filter api exec ts-node scripts/preview-email.ts
 *   pnpm --filter api exec ts-node scripts/preview-email.ts email-verification
 *
 * The generated folder is git-ignored. This is a local design/preview helper;
 * production delivery uses MAIL_TRANSPORT=smtp.
 */
import * as fs from 'fs';
import * as path from 'path';
import { renderMailTemplate } from '../src/mail/mail-templates';
import {
  MAIL_TEMPLATE_NAMES,
  type MailTemplateData,
  type MailTemplateName,
} from '../src/mail/mail.types';

const sample: MailTemplateData = {
  recipientName: 'سارا محمدی',
  actionUrl: 'https://hamclass.example/dashboard',
  actionLabel: 'مشاهده در داشبورد',
  courseTitle: 'ریاضی عمومی ۱',
  resourceTitle: 'جزوه فصل سوم',
  counterpartName: 'علی رضایی',
  status: 'accepted',
  detail: 'مدرس درخواست شما را پذیرفت. لطفاً مبلغ کلاس را پرداخت کنید.',
  reason: 'زمان پیشنهادی با برنامه مدرس هم‌خوانی نداشت.',
  reference: 'BK-1405-0042',
  startTime: new Date('2026-11-25T08:30:00.000Z'),
  endTime: new Date('2026-11-25T10:00:00.000Z'),
  amountRials: 1_200_000,
  refundRials: 600_000,
  supportEmail: 'support@hamclass.local',
};

const requested = process.argv[2] as MailTemplateName | undefined;
const names = requested ? [requested] : [...MAIL_TEMPLATE_NAMES];
const outputDir = path.resolve(__dirname, '..', 'email-previews');
fs.mkdirSync(outputDir, { recursive: true });

for (const name of names) {
  const rendered = renderMailTemplate(name, sample);
  const file = path.join(outputDir, `${name}.html`);
  fs.writeFileSync(file, rendered.html, 'utf8');
  console.log(`${name}: ${rendered.subject} -> ${file}`);
}
