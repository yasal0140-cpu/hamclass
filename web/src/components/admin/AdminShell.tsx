'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode } from 'react';

const links = [
  { href: '/admin', label: 'نمای کلی' },
  { href: '/admin/users', label: 'کاربران' },
  { href: '/admin/queues', label: 'صف‌های بازبینی' },
  { href: '/admin/settings', label: 'تنظیمات' },
  { href: '/admin/finance', label: 'مالی' },
  { href: '/admin/audit', label: 'رویدادهای حسابرسی' },
  { href: '/admin/universities', label: 'دانشگاه‌ها' },
  { href: '/admin/resources', label: 'منابع' },
  { href: '/admin/outbox', label: 'ایمیل و صندوق ارسال' },
  { href: '/admin/analytics', label: 'تحلیل قیف' },
  { href: '/admin/ops', label: 'مشاهدات عملیاتی' },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6">
          <h1 className="text-2xl font-bold">کنسول مدیریت</h1>
          <p className="text-sm text-muted-foreground mt-1">
            دسترسی‌ها بر اساس نقش و هر اقدام حساس در رویدادهای حسابرسی ثبت
            می‌شود.
          </p>
        </header>
        <nav aria-label="بخش‌های مدیریت" className="mb-6">
          <ul className="flex flex-wrap gap-2">
            {links.map((link) => {
              const active =
                link.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-block rounded-card border px-3 py-1.5 text-sm ${
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-hairline hover:bg-accent'
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {children}
      </div>
    </div>
  );
}
