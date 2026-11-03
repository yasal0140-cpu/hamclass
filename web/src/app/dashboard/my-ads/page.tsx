'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import fa from '../../../locales/fa';
import { EmptyState, LoadingState } from '../../../components/StatusStates';

type Ad = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
  status: string;
  viewCount: number;
  moderationReason?: string | null;
  createdAt: string;
};

const statusLabels: Record<string, string> = {
  draft: fa.stateStatus.draft || 'پیش‌نویس',
  published: fa.stateStatus.active || 'منتشرشده',
  paused: 'متوقف',
  hidden: 'مخفی',
  rejected: fa.stateStatus.declined || 'ردشده',
  deleted: fa.stateStatus.deleted || 'حذفشده',
};

const nextActionHints: Record<string, string> = {
  draft: 'این آگهی پیش‌نویس است. برای نمایش، آن را منتشر کنید.',
  published: 'آگهی فعال است. می‌توانید آن را متوقف یا ویرایش کنید.',
  paused: 'آگهی متوقف است. برای انتشار دوباره، ادامه دهید.',
  hidden: 'آگهی توسط مدیریت مخفی شده است.',
  rejected: 'آگهی توسط مدیریت رد شده است.',
  deleted: 'این آگهی حذف شده است.',
};

export default function MyAdsPage() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/ads/my`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign(
            `/login?returnTo=${encodeURIComponent('/dashboard/my-ads')}`,
          );
          return;
        }
        if (!response.ok) throw new Error(fa.loadingError);
        setAds((await response.json()) as Ad[]);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : fa.loadingError,
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen p-4">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen p-4">
        <div className="mx-auto max-w-md text-center">
          <EmptyState title={error} />
          <Link href="/login" className="text-primary hover:underline">
            {fa.signIn}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold mb-6">{fa.myAds}</h1>
        {ads.length === 0 ? (
          <EmptyState
            title={fa.noItemsYet}
            description={fa.dashboardEmptyDescription}
          />
        ) : (
          <table className="w-full border-collapse border">
            <thead>
              <tr className="border-b bg-muted text-muted-foreground text-sm">
                <th className="p-3 text-left">{fa.course}</th>
                <th className="p-3 text-left">{fa.pricePerHour}</th>
                <th className="p-3 text-left">{fa.delivery}</th>
                <th className="p-3 text-left">وضعیت</th>
                <th className="p-3 text-left"> بازدید</th>
                <th className="p-3 text-left">عمل بعدی</th>
              </tr>
            </thead>
            <tbody>
              {ads.map((ad) => (
                <tr key={ad.id} className="border-b">
                  <td className="p-3">
                    <h3 className="font-medium">{ad.courseTitle}</h3>
                    {ad.moderationReason && (
                      <p className="text-xs text-red-600 mt-1">
                        {ad.moderationReason}
                      </p>
                    )}
                  </td>
                  <td className="p-3">
                    {ad.pricePerHour} {fa.priceToman} / {fa.hour}
                  </td>
                  <td className="p-3">
                    {fa.deliveryModes[ad.deliveryMode] || ad.deliveryMode}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-xs ${
                      ad.status === 'published'
                        ? 'bg-green-100 text-green-700'
                        : ad.status === 'draft'
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {statusLabels[ad.status] || ad.status}
                    </span>
                  </td>
                  <td className="p-3">{ad.viewCount || 0}</td>
                  <td className="p-3">
                    <p className="text-sm text-muted-foreground">
                      {nextActionHints[ad.status] || ''}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Link
          href="/ad/create"
          className="mt-6 inline-block rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary-foreground hover:text-primary"
        >
          {fa.postAd}
        </Link>
      </div>
    </main>
  );
}
