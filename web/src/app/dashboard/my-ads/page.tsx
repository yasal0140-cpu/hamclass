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
  createdAt: string;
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
          <div className="grid gap-4">
            {ads.map((ad) => (
              <article
                key={ad.id}
                className="rounded-lg border p-4 flex justify-between items-start"
              >
                <div>
                  <h3 className="font-medium">{ad.courseTitle}</h3>
                  <p className="text-sm text-muted-foreground">
                    {ad.deliveryMode}
                  </p>
                  <p className="text-sm font-semibold mt-1">
                    {ad.pricePerHour} {fa.priceToman}
                  </p>
                </div>
                <span className="text-xs px-2 py-1 rounded border text-muted-foreground">
                  {ad.status}
                </span>
              </article>
            ))}
          </div>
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
