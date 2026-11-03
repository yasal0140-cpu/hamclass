'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  Mail,
  GraduationCap,
  BookOpen,
  CreditCard,
  Film,
  Settings,
  ChevronRight,
} from 'lucide-react';
import fa from '@/locales/fa';
import { StatusBadge } from '@/components/ui/StatusBadge';

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  real: boolean;
};

const navItems: NavItem[] = [
  { href: '/dashboard/my-ads', label: fa.myAds, icon: <FileText />, real: true },
  { href: '/dashboard/requests-sent', label: fa.requestsSent, icon: <Mail />, real: false },
  { href: '/dashboard/requests-received', label: fa.requestsReceived, icon: <Mail />, real: false },
  { href: '/dashboard/my-classes', label: fa.myClasses, icon: <GraduationCap />, real: false },
  { href: '/dashboard/my-resources', label: fa.myResources, icon: <BookOpen />, real: false },
  { href: '/dashboard/purchases', label: fa.purchases, icon: <CreditCard />, real: false },
  { href: '/dashboard/transactions', label: fa.transactions, icon: <Film />, real: false },
  { href: '/dashboard/settings', label: fa.settings, icon: <Settings />, real: true },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{fa.dashboard}</h1>
            <p className="text-muted-foreground text-sm">
              مدیریت حساب و آگهی‌های شما
            </p>
          </div>
          <Link
            href="/ad/create"
            className="rounded-card bg-primary px-4 py-2 text-primary-foreground font-medium hover:bg-primary/90"
          >
            {fa.postAd}
          </Link>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar */}
          <aside className="lg:col-span-3">
            <nav aria-label={fa.dashboard} className="space-y-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-card text-sm transition-colors ${
                      isActive
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-transparent text-muted-foreground hover:bg-accent hover:text-primary'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </aside>

          {/* Main content */}
          <div className="lg:col-span-9">
            <nav className="flex items-center gap-1 mb-6 text-sm text-muted-foreground">
              <span>{fa.dashboard}</span>
              <ChevronRight className="h-3 w-3" />
              <span>{pathname.split('/').pop() || ''}</span>
            </nav>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
