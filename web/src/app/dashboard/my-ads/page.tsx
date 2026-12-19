'use client';
import { apiBase } from '../../../lib/api-url';

import { useCallback, useEffect, useState } from 'react';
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

export default function MyAdsPage() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/ads/my`, {
        credentials: 'include',
      });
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
      setError(null);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (
    ad: Ad,
    action: 'publish' | 'pause' | 'resume' | 'delete',
  ) => {
    if (
      action === 'delete' &&
      typeof window !== 'undefined' &&
      !window.confirm(fa.deleteAdConfirm)
    ) {
      return;
    }
    setActingId(ad.id);
    setError(null);
    setNotice(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(
        action === 'delete'
          ? `${apiUrl}/api/v1/ads/${encodeURIComponent(ad.id)}`
          : `${apiUrl}/api/v1/ads/${encodeURIComponent(ad.id)}/${action}`,
        {
          method: action === 'delete' ? 'DELETE' : 'POST',
          credentials: 'include',
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.actionFailed);
        throw new Error(failure.message);
      }
      setNotice(
        action === 'delete'
          ? fa.adDeleted
          : action === 'publish'
            ? fa.adPublished
            : action === 'pause'
              ? fa.adPaused
              : fa.adResumed,
      );
      await load();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.actionFailed,
      );
    } finally {
      setActingId(null);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-2xl font-bold mb-6">{fa.myAds}</h1>
        {error && (
          <div role="alert" className="mb-4 rounded-card border border-coral/30 bg-coral/10 p-3 text-sm text-coral">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mb-4 rounded-card border border-hairline bg-teal-tint p-3 text-sm text-teal-dark">
            {notice}
          </div>
        )}
        {ads.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState
              title={fa.myAdsEmpty}
              description={fa.dashboardEmptyDescription}
            />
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
                        <span className="text-muted-foreground">
                          {fa.viewsLabel}
                        </span>
                        <span className="font-medium">{ad.viewCount || 0}</span>
                      </div>
                      <StatusBadge status={ad.status} size="md" />
                      <span className="text-muted-foreground">
                        {formatToman(ad.pricePerHour)} / ساعت
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Link
                        href={`/ad/${encodeURIComponent(ad.id)}`}
                        className="text-sm text-primary hover:underline"
                      >
                        {fa.viewDetails}
                      </Link>
                      {ad.status === 'draft' && (
                        <Button
                          size="sm"
                          onClick={() => void runAction(ad, 'publish')}
                          disabled={actingId !== null}
                          isLoading={actingId === ad.id}
                        >
                          {fa.publishAd}
                        </Button>
                      )}
                      {ad.status === 'published' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void runAction(ad, 'pause')}
                          disabled={actingId !== null}
                          isLoading={actingId === ad.id}
                        >
                          {fa.pauseAd}
                        </Button>
                      )}
                      {ad.status === 'paused' && (
                        <Button
                          size="sm"
                          onClick={() => void runAction(ad, 'resume')}
                          disabled={actingId !== null}
                          isLoading={actingId === ad.id}
                        >
                          {fa.resumeAd}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void runAction(ad, 'delete')}
                        disabled={actingId !== null}
                        isLoading={actingId === ad.id}
                      >
                        {fa.deleteAd}
                      </Button>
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
