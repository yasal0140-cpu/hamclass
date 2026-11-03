'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, Mail, User, LogOut, ChevronDown, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import fa from '@/locales/fa';

type LayoutProps = { children: React.ReactNode };

export default function HeaderLayout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const signOut = async () => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/users/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (response.ok) {
        router.push('/login');
      }
    } catch {
      // Ignore errors on logout
    }
  };

  const isLoggedIn = () => {
    // We can't check auth state without a cookie store, so we show both
    // states; the API handles redirects.
    return true;
  };

  return (
    <div className="flex flex-col min-h-screen">
      {/* Skip to content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-card"
      >
       رفتن به محتوا
      </a>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-primary font-bold text-lg">
            <span className="bg-primary p-1.5 rounded text-primary-foreground font-bold">
              H
            </span>
            <span className="font-extrabold">{fa.appName}</span>
          </Link>

          {/* Desktop navigation */}
          <nav className="hidden md:flex items-center gap-6">
            <Link
              href="/search"
              className={`text-sm font-medium ${pathname === '/search' ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}
            >
              {fa.search}
            </Link>
            <Link
              href="/ad/create"
              className="rounded-card bg-primary px-3 py-1.5 text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              {fa.postAd}
            </Link>
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className="text-sm font-medium text-muted-foreground hover:text-primary"
              >
                {fa.signIn}
              </Link>
              <Link
                href="/register"
                className="rounded-card border border-input px-3 py-1.5 text-sm font-medium hover:bg-accent"
              >
                {fa.createOne}
              </Link>
            </div>
          </nav>

          {/* Mobile menu button */}
          <button
            className="md:hidden p-2 rounded-card hover:bg-accent"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="منو"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-background border-b border-border p-4 flex flex-col gap-4">
          <nav className="flex flex-col gap-2">
            <Link
              href="/search"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-card hover:bg-accent"
            >
              {fa.search}
            </Link>
            <Link
              href="/ad/create"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-card hover:bg-accent"
            >
              {fa.postAd}
            </Link>
            <Link
              href="/profile/settings"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-card hover:bg-accent"
            >
              {fa.profileSettings}
            </Link>
          </nav>
          <div className="mt-auto pt-4 border-t border-border">
            <Button
              variant="outline"
              onClick={signOut}
              className="w-full"
            >
              {fa.signOut}
            </Button>
          </div>
        </div>
      )}

      <main id="main-content">{children}</main>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-muted/50 py-8">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-bold text-primary">
            <span className="bg-primary p-1 rounded text-primary-foreground">H</span>
            <span>{fa.appName}</span>
          </div>
          <nav className="flex items-center gap-6 text-sm">
              <Link href="/policies" className="text-muted-foreground hover:text-primary">
                سیاست‌ها
              </Link>
            <Link href="/" className="text-muted-foreground hover:text-primary">
              {fa.home}
            </Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <a
              href="mailto:support@example.com"
              className="flex items-center gap-1 text-muted-foreground hover:text-primary"
            >
              <Mail className="h-4 w-4" />
              <span>پشتیبانی</span>
            </a>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {fa.informationalOnly || 'این پروژه صرفاً برای آموزش است.'}
        </p>
      </footer>
    </div>
  );
}
