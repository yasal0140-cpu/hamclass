'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type EmailCategory = {
  category: string;
  label: string;
  optional: boolean;
  enabled: boolean;
  templates: Array<{ name: string; label: string; essential: boolean }>;
};

type PreferencesResponse = {
  email: string;
  categories: EmailCategory[];
};

export default function DashboardSettingsPage() {
  const [data, setData] = useState<PreferencesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${apiBase()}/api/v1/email-preferences`, {
      credentials: 'include',
    })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await parseApiError(
            response,
            'خطا در دریافت تنظیمات ایمیل',
          );
          throw new Error(failure.message);
        }
        return (await response.json()) as PreferencesResponse;
      })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'خطای نامشخص',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggle = async (category: EmailCategory) => {
    setBusy(category.category);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/email-preferences`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: category.category,
          enabled: !category.enabled,
        }),
      });
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'خطا در ذخیره تنظیمات',
        );
        throw new Error(failure.message);
      }
      setData((current) =>
        current
          ? {
              ...current,
              categories: current.categories.map((item) =>
                item.category === category.category
                  ? { ...item, enabled: !item.enabled }
                  : item,
              ),
            }
          : current,
      );
      setNotice('تنظیمات ایمیل ذخیره شد.');
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'خطای نامشخص',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-2">{fa.settings}</h2>
      <p className="text-sm text-muted-foreground mb-4">
        ایمیل‌های امنیتی، حساب، پرداخت و رزرو همیشه ارسال می‌شوند. فقط
        اطلاع‌رسانی‌های اختیاری مانند یادآوری ثبت نظر قابل لغو است.
      </p>

      {error && (
        <p className="text-sm text-coral-dark mb-3" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-green-700 mb-3" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <LoadingState title={fa.loading} />
      ) : !data ? (
        <EmptyState title="تنظیمات ایمیل در دسترس نیست" />
      ) : (
        <Card className="p-5 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-semibold">ایمیل‌های تراکنشی</h3>
              <p className="text-xs text-muted-foreground font-mono" dir="ltr">
                {data.email}
              </p>
            </div>
            <Link
              href="/profile/settings"
              className="text-sm text-indigo hover:underline"
            >
              ویرایش پروفایل
            </Link>
          </div>

          <ul className="space-y-3">
            {data.categories.map((category) => (
              <li
                key={category.category}
                className="rounded-card border border-hairline p-3"
              >
                <label
                  htmlFor={`email-enabled-${category.category}`}
                  className="flex items-start gap-3"
                >
                  <span className="sr-only">تنظیم ایمیل</span>
                  <input
                    id={`email-enabled-${category.category}`}
                    type="checkbox"
                    className="mt-1 h-4 w-4"
                    checked={category.enabled}
                    disabled={!category.optional || busy === category.category}
                    onChange={() => void toggle(category)}
                    aria-describedby={`email-category-${category.category}`}
                  />
                  <span>
                    <span className="font-medium">{category.label}</span>
                    <span
                      id={`email-category-${category.category}`}
                      className="block text-xs text-muted-foreground mt-1"
                    >
                      {category.optional
                        ? 'اختیاری — با لغو، این نوع ایمیل ارسال نمی‌شود.'
                        : 'ضروری — قابل لغو نیست.'}
                    </span>
                    <span className="block text-xs text-muted-foreground mt-1">
                      {category.templates.map((template) => template.label).join('، ')}
                    </span>
                  </span>
                </label>
                {busy === category.category && (
                  <p className="text-xs text-muted-foreground mt-2">
                    در حال ذخیره…
                  </p>
                )}
              </li>
            ))}
          </ul>

          <p className="mt-4 text-xs text-muted-foreground">
            لینک لغو اشتراک داخل ایمیل‌های اختیاری نیز همین تنظیم را تغییر
            می‌دهد و با امضای امن اعتبارسنجی می‌شود.
          </p>
        </Card>
      )}

      <Button variant="outline" asChild>
        <Link href="/dashboard">بازگشت به داشبورد</Link>
      </Button>
    </main>
  );
}
