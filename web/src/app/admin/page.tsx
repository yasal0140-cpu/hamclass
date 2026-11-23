'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import fa from '@/locales/fa';

const sections = [
  {
    href: '/admin/users',
    title: 'کاربران و پشتیبانی',
    description:
      'جست‌وجوی کاربر، مشاهده پروفایل، تعلیق/فعال‌سازی با دلیل، یادداشت داخلی و تغییر نقش.',
  },
  {
    href: '/admin/queues',
    title: 'صف‌های بازبینی',
    description:
      'آگهی‌ها، منابع، نظرات و گزارش‌های کاربران با دلیل بازبینی و امکان بازگردانی.',
  },
  {
    href: '/admin/settings',
    title: 'تنظیمات نسخه‌دار',
    description:
      'کمیسیون، بازه قیمت، ارز نمایشی، مهلت‌ها و توقف پرداخت با تأیید دوم برای تنظیمات مالی.',
  },
  {
    href: '/admin/finance',
    title: 'مالی و تسویه',
    description:
      'تراکنش‌ها، دفتر کل، مغایرت‌گیری، اختلاف‌ها، بازپرداخت‌ها، موجودی و درخواست‌های تسویه.',
  },
  {
    href: '/admin/audit',
    title: 'رویدادهای حسابرسی',
    description:
      'رویدادهای فقط‌افزودنی ورود، مشاهده داده حساس، بازبینی، تعلیق، تنظیمات، مالی و خروجی.',
  },
  {
    href: '/admin/universities',
    title: 'دانشگاه‌ها',
    description:
      'صف پیشنهاد دانشگاه، ادغام دانشگاه‌های تکراری و مدیریت نام‌های جایگزین.',
  },
];

export default function AdminOverviewPage() {
  return (
    <main id="main-content">
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.href} className="p-5">
            <h2 className="text-lg font-bold">
              <Link href={section.href} className="hover:text-primary">
                {section.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {section.description}
            </p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">
        {fa.appName} — دسترسی مدیران ارشد و مالی بدون MFA است؛ برای اقدام‌های
        حساس تأیید مجدد رمز عبور الزامی است.
      </p>
    </main>
  );
}
