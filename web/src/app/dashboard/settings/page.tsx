'use client';

import Link from 'next/link';
import fa from '../../../locales/fa';

export default function SettingsPage() {
  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-2xl font-bold mb-6">{fa.settings}</h1>
        <Link
          href="/profile/settings"
          className="inline-block rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary-foreground hover:text-primary"
        >
          {fa.profileSettings}
        </Link>
      </div>
    </main>
  );
}
