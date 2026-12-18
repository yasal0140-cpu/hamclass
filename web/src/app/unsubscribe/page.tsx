'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';

type UnsubscribeResult = {
  email: string;
  category: string;
  label: string;
  alreadyDisabled: boolean;
  message: string;
};

export default function UnsubscribePage() {
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading');
  const [result, setResult] = useState<UnsubscribeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setState('error');
      setError('لینک لغو اشتراک معتبر نیست.');
      return;
    }
    fetch(`${apiBase()}/api/v1/email-preferences/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await parseApiError(
            response,
            'لینک لغو اشتراک معتبر نیست.',
          );
          throw new Error(failure.message);
        }
        return (await response.json()) as UnsubscribeResult;
      })
      .then((body) => {
        setResult(body);
        setState('done');
      })
      .catch((requestError: unknown) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'خطای نامشخص',
        );
        setState('error');
      });
  }, []);

  return (
    <main
      id="main-content"
      className="min-h-screen bg-background p-4 flex items-center justify-center"
    >
      <Card className="p-6 max-w-lg w-full text-center">
        <h1 className="text-xl font-bold mb-3">لغو ایمیل‌های اختیاری</h1>
        {state === 'loading' && <LoadingState title="در حال بررسی لینک" />}
        {state === 'done' && result && (
          <>
            <p className="text-sm mb-3" role="status">
              {result.alreadyDisabled
                ? 'این دسته از قبل لغو شده بود.'
                : `دسته «${result.label}» با موفقیت لغو شد.`}
            </p>
            <p className="text-xs text-muted-foreground font-mono mb-4" dir="ltr">
              {result.email}
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              ایمیل‌های امنیتی، حساب، پرداخت و رزرو همچنان ارسال می‌شوند و قابل
              لغو نیستند.
            </p>
          </>
        )}
        {state === 'error' && (
          <p className="text-sm text-coral-dark mb-4" role="alert">
            {error}
          </p>
        )}
        <Link
          href="/dashboard/settings"
          className="text-sm text-indigo hover:underline"
        >
          مدیریت تنظیمات ایمیل
        </Link>
      </Card>
    </main>
  );
}
