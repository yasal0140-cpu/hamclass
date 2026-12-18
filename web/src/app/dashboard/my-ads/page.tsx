'use client';
import { apiBase } from '../../../lib/api-url';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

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
  draft: fa.stateStatus.draft,
  published: fa.stateStatus.published,
  paused: 'متوقف',
  hidden: 'مخفی',
  rejected: fa.stateStatus.declined,
  deleted: fa.stateStatus.deleted,
};

export default function MyAdsPage() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = apiBase();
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
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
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
      <main className="min-h-screen p-4" id="main-content">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <div className="mx-auto max-w-md text-center">
          <EmptyState title={error} />
          <Link
            href="/login"
            className="text-primary hover:underline mt-4 inline-block"
          >
            {fa.signIn}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-2xl font-bold mb-6">{fa.myAds}</h1>
        {ads.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.noItemsYet} description={fa.dashboardEmptyDescription} />
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/ad/create">{fa.postAd}</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <>
            <div className="space-y-4">
              {ads.map((ad) => (
                <Card key={ad.id} className="p-5 hover:shadow-md transition-shadow">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">{ad.courseTitle}</h3>
                      {ad.moderationReason && (
                        <p className="text-xs text-red-600 mt-1 truncate">
                          {ad.moderationReason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col md:flex-row gap-3 text-sm">
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">بازدید</span>
                        <span className="font-medium">{ad.viewCount || 0}</span>
                      </div>
                      <StatusBadge status={ad.status} size="md" />
                      <span className="text-muted-foreground">
                        {formatToman(ad.pricePerHour)} / ساعت
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        href={`/ad/${encodeURIComponent(ad.id)}`}
                        className="text-sm text-primary hover:underline"
                      >
                        مشاهده
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/ad/create">{fa.postAd}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
