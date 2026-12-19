'use client';
import { apiBase } from '../lib/api-url';
import {
  DEFAULT_PUBLIC_CONFIG,
  fetchPublicConfig,
} from '../lib/public-config';
import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, ChevronDown, Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import fa from '@/locales/fa';

type LayoutProps = { children: React.ReactNode };

export default function HeaderLayout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const [supportEmail, setSupportEmail] = React.useState(
    DEFAULT_PUBLIC_CONFIG.supportEmail,
  );
  const pathname = usePathname();
  const router = useRouter();

  React.useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((config) => {
      if (active) setSupportEmail(config.supportEmail);
    });
    return () => {
      active = false;
    };
  }, []);

  const signOut = async () => {
    try {
      const apiUrl = apiBase();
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

  const authed = isLoggedIn();

  return (
    <div className="flex flex-col min-h-screen">
      {/* Skip to content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-indigo focus:text-white focus:rounded-control"
      >
        {fa.skipToContent}
      </a>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b-[3px] border-gold bg-surface/95 backdrop-blur-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2"
            aria-label={fa.appName}
          >
            <Logo wordmark width={40} height={40} className="flex-shrink-0" />
          </Link>

          {/* Desktop navigation */}
          <nav className="hidden md:flex items-center gap-6">
            <Link
              href="/search"
              onClick={() => setUserMenuOpen(false)}
              className={`px-3 py-2 text-sm font-medium border-b-2 border-transparent transition-colors ${pathname === '/search' ? 'border-indigo text-indigo font-semibold' : 'text-muted-text hover:text-indigo hover:border-transparent'}`}
            >
              {fa.search}
            </Link>
            <Link
              href="/ad/create"
              onClick={() => setUserMenuOpen(false)}
              className={`px-3 py-2 text-sm font-medium border-b-2 border-transparent transition-colors ${pathname === '/ad/create' ? 'border-indigo text-indigo font-semibold' : 'text-muted-text hover:text-indigo hover:border-transparent'}`}
            >
              {fa.postAd}
            </Link>

            <div className="flex items-center gap-3">
              {authed ? (
                <div className="relative inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    aria-label={fa.profileSettings}
                    aria-expanded={userMenuOpen}
                    className="flex items-center gap-1 rounded-control focus:outline-none focus:ring-2 focus:ring-indigo"
                  >
                    <Avatar alt="کاربر" className="w-8 h-8" />
                    <ChevronDown className="h-4 w-4 text-muted-text" />
                  </button>
                  <div
                    className={`absolute right-0 mt-2 w-48 rounded-card border border-hairline bg-surface text-ink shadow-lg ${
                      userMenuOpen ? 'block' : 'hidden'
                    }`}
                    role="menu"
                  >
                    <Link
                      href="/profile/settings"
                      onClick={() => setUserMenuOpen(false)}
                      className="block px-4 py-3 text-sm hover:bg-neutral-chip"
                    >
                      {fa.profileSettings}
                    </Link>
                    <button
                      onClick={signOut}
                      className="block w-full text-right px-4 py-3 text-sm text-coral hover:bg-neutral-chip"
                    >
                      {fa.signOut}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setUserMenuOpen(false)}
                    className="text-sm font-medium text-muted-text hover:text-indigo"
                  >
                    {fa.signIn}
                  </Link>
                  <Button variant="gold" asChild className="w-auto">
                    <Link href="/register">{fa.registerFree}</Link>
                  </Button>
                </>
              )}
            </div>
          </nav>

          {/* Mobile menu button */}
          <button
            className="md:hidden p-2 rounded-control border border-hairline bg-surface text-ink hover:bg-neutral-chip"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={fa.mobileMenu}
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>
      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-surface border-b-[3px] border-gold p-4 flex flex-col gap-2">
          <nav className="flex flex-col gap-1">
            <Link
              href="/search"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-control border border-hairline bg-surface text-ink font-medium hover:border-indigo hover:text-indigo"
            >
              {fa.search}
            </Link>
            <Link
              href="/ad/create"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-control border border-hairline bg-surface text-ink font-medium hover:border-indigo hover:text-indigo"
            >
              {fa.postAd}
            </Link>
            {authed ? (
              <>
                <Link
                  href="/profile/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-control border border-hairline bg-surface text-ink font-medium hover:border-indigo hover:text-indigo"
                >
                  {fa.profileSettings}
                </Link>
                <button
                  onClick={signOut}
                  className="block w-full text-right px-3 py-2.5 rounded-control border border-hairline bg-surface text-coral font-medium hover:bg-neutral-chip"
                >
                  {fa.signOut}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-control border border-hairline bg-surface text-ink font-medium hover:border-indigo hover:text-indigo"
                >
                  {fa.signIn}
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-control border border-hairline bg-surface text-ink font-medium hover:border-indigo hover:text-indigo"
                >
                  {fa.createOne}
                </Link>
              </>
            )}
          </nav>
        </div>
      )}

      <main id="main-content">{children}</main>

      {/* Footer */}
      <footer className="mt-auto border-t border-hairline bg-surface py-10">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6">
          <Link
            href="/"
            className="flex items-center gap-2"
            aria-label={fa.appName}
          >
            <Logo width={36} height={36} className="flex-shrink-0" />
          </Link>
          <nav className="flex flex-col md:flex-row items-center gap-4 md:gap-8 text-sm">
            <Link
              href="/policies"
              className="text-muted-text hover:text-indigo"
            >
              {fa.policies}
            </Link>
            <Link
              href="/"
              className="text-muted-text hover:text-indigo"
            >
              {fa.home}
            </Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <a
              href={`mailto:${supportEmail}`}
              aria-label={`${fa.support}: ${supportEmail}`}
              className="flex items-center gap-2 text-muted-text hover:text-indigo"
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span>{fa.support}</span>
              <span dir="ltr" className="font-mono text-xs">
                {supportEmail}
              </span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

