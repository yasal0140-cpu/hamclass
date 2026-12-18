'use client';
import { apiBase } from '../../../lib/api-url';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { useReauth } from '@/components/admin/Reauth';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type Purchase = {
  id: string;
  status: string;
  price: number;
  paymentId: string | null;
  createdAt: string;
  paidAt: string | null;
  resource: {
    id: string;
    title: string;
    course: string;
    type: string;
    status: string;
    previewMeta: {
      title: string;
      pageCount: number | null;
      files: { fileName: string; mimeType: string; sizeBytes: number }[];
    } | null;
  } | null;
  entitlement: {
    id: string;
    status: string;
    revokedAt: string | null;
    revokedReason: string | null;
  } | null;
};

const apiUrl = apiBase();

export default function PurchasesPage() {
  const { fetchWithReauth, dialog } = useReauth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);

  const requestRefund = useCallback(async (purchase: Purchase) => {
    if (!purchase.paymentId) return;
    setRefundingId(purchase.id);
    setError(null);
    try {
      const response = await fetchWithReauth(
        `${apiUrl}/api/v1/payments/${purchase.paymentId}/refund`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refundAmount: purchase.price }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      window.location.reload();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
      setRefundingId(null);
    }
  }, [fetchWithReauth]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/resources/purchases`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign(
            `/login?returnTo=${encodeURIComponent('/dashboard/purchases')}`,
          );
          return;
        }
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        setPurchases((await response.json()) as Purchase[]);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error ? requestError.message : fa.loadingError,
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const download = useCallback(async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    try {
      const response = await fetch(
        `${apiUrl}/api/v1/resources/orders/${orderId}/download-url`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttlMinutes: 10 }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const data = (await response.json()) as { downloadUrl: string };
      window.location.assign(`${apiUrl}${data.downloadUrl}`);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setBusyId(null);
    }
  }, []);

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
        <h1 className="text-2xl font-bold mb-2">{fa.resourcePurchases}</h1>
        {error && <p className="text-xs text-coral-dark mb-4">{error}</p>}

        {purchases.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.resourcePurchasesEmpty} />
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/resource">{fa.resourceMarket}</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {purchases.map((purchase) => {
              const downloadable =
                purchase.entitlement?.status === 'active' &&
                ['paid', 'completed'].includes(purchase.status);
              return (
                <Card key={purchase.id} className="p-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">
                        <Link
                          href={`/resource/${encodeURIComponent(purchase.resource?.id ?? '')}`}
                          className="hover:text-primary"
                        >
                          {purchase.resource?.title ?? '—'}
                        </Link>
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        {purchase.resource?.course} ·{' '}
                        {formatToman(purchase.price)} ·{' '}
                        {new Date(purchase.createdAt).toLocaleDateString('fa-IR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={purchase.status} size="md" />
                      {purchase.entitlement?.status === 'revoked' && (
                        <span className="text-xs text-red-600">
                          باطل‌شده
                        </span>
                      )}
                    </div>
                  </div>

                  {downloadable && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => download(purchase.id)}
                        disabled={busyId === purchase.id}
                        isLoading={busyId === purchase.id}
                      >
                        {fa.resourceDownload}
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        {fa.resourceDownloadHint}
                      </span>
                      {purchase.paymentId &&
                        ['paid', 'completed'].includes(purchase.status) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => requestRefund(purchase)}
                            disabled={refundingId === purchase.id}
                            isLoading={refundingId === purchase.id}
                          >
                            {fa.resourceRefund}
                          </Button>
                        )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
      {dialog}
    </main>
  );
}
