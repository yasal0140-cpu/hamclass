'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import fa from '../../locales/fa';
import { EmptyState, LoadingState } from '../../components/StatusStates';

type NavItem = {
  href: string;
  label: string;
  real: boolean;
};

const navItems: NavItem[] = [
  { href: '/dashboard/my-ads', label: fa.myAds, real: true },
  { href: '/dashboard/requests-sent', label: fa.requestsSent, real: false },
  { href: '/dashboard/requests-received', label: fa.requestsReceived, real: false },
  { href: '/dashboard/my-classes', label: fa.myClasses, real: false },
  { href: '/dashboard/my-resources', label: fa.myResources, real: false },
  { href: '/dashboard/purchases', label: fa.purchases, real: false },
  { href: '/dashboard/transactions', label: fa.transactions, real: false },
  { href: '/dashboard/settings', label: fa.settings, real: true },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen p-4">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <nav className="mb-6">
        <Link href="/" className="text-primary hover:underline mr-6 inline-block">
          {fa.home}
        </Link>
        <Link
          href="/dashboard/my-ads"
          className={`text-primary hover:underline ${pathname === '/dashboard/my-ads' ? 'font-bold' : ''} mr-6 inline-block`}
        >
          {fa.dashboard}
        </Link>
      </nav>

      <aside className="w-full max-w-md mb-6">
        <nav aria-label={fa.dashboard} className="space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? 'page' : undefined}
              className={`block px-4 py-3 rounded-lg border text-sm ${
                pathname === item.href
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'text-muted-foreground border-transparent hover:bg-muted hover:text-primary'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="mx-auto max-w-3xl">{children}</div>
    </main>
  );
}
