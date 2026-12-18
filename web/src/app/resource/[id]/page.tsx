'use client';
import { apiBase } from '../../../lib/api-url';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type Listing = {
  id: string;
  title: string;
  course: string;
  type: string;
  price: number;
  description: string | null;
  status: string;
  stock: number | null;
  previewMeta: {
    title: string;
    pageCount: number | null;
    files: { fileName: string; mimeType: string; sizeBytes: number }[];
  } | null;
  seller: { id: string; name: string; username: string };
  university: { id: string; name: string } | null;
  createdAt: string;
};

const typeLabels: Record<string, string> = {
  notes: fa.resourceTypeNotes,
  summary: fa.resourceTypeSummary,
  slides: fa.resourceTypeSlides,
  other: fa.resourceTypeOther,
};

export default function ResourceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const apiUrl = apiBase();
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/resources/${id}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        setListing((await response.json()) as Listing);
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
  }, [id]);

  const buy = async () => {
    if (!id || !listing) return;
    setBuying(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const orderResponse = await fetch(`${apiUrl}/api/v1/resources/orders`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: id,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (orderResponse.status === 401) {
        router.push(`/login?returnTo=${encodeURIComponent(`/resource/${id}`)}`);
        return;
      }
      if (!orderResponse.ok) {
        const failure = await parseApiError(orderResponse, fa.resourceBuyFailed);
        setError(failure.message);
        return;
      }
      const order = (await orderResponse.json()) as { id: string };

      const paymentResponse = await fetch(`${apiUrl}/api/v1/payments`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceOrderId: order.id,
          type: 'resource',
        }),
      });
      if (!paymentResponse.ok) {
        const failure = await parseApiError(
          paymentResponse,
          fa.paymentFailed,
        );
        setError(failure.message);
        return;
      }
      const payment = (await paymentResponse.json()) as {
        id: string;
        providerRef?: string | null;
      };
      if (!payment.providerRef) {
        setError(fa.paymentVerification);
        return;
      }

      const confirmResponse = await fetch(
        `${apiUrl}/api/v1/payments/${payment.id}/confirm`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerRef: payment.providerRef }),
        },
      );
      if (!confirmResponse.ok) {
        const failure = await parseApiError(
          confirmResponse,
          fa.resourceBuyFailed,
        );
        setError(failure.message);
        return;
      }
      router.push('/dashboard/purchases?success=true');
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.resourceBuyFailed,
      );
    } finally {
      setBuying(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  if (error && !listing) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <div className="mx-auto max-w-md text-center">
          <EmptyState title={error} />
          <Link href="/resource" className="text-primary hover:underline mt-4 inline-block">
            {fa.backHome}
          </Link>
        </div>
      </main>
    );
  }

  if (!listing) return null;

  const soldOut = listing.stock === 0 || listing.status === 'sold_out';

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-3xl">
        <nav className="mb-4">
          <Link href="/resource" className="text-sm text-muted-foreground hover:text-primary">
            {fa.resourceMarket}
          </Link>
        </nav>
        <Card className="p-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">{listing.title}</h1>
              <p className="text-sm text-muted-foreground mt-2">
                {listing.course} · {typeLabels[listing.type] ?? listing.type}
                {listing.university ? ` · ${listing.university.name}` : ''}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {listing.seller?.name ?? ''}
              </p>
            </div>
            <div className="text-left">
              <p className="text-lg font-bold">{formatToman(listing.price)}</p>
              {listing.stock !== null && (
                <p className="text-xs text-muted-foreground mt-1">
                  {listing.stock > 0
                    ? `${listing.stock} موجود`
                    : fa.resourceSoldOut}
                </p>
              )}
            </div>
          </div>

          {listing.description && (
            <p className="text-sm mt-6 whitespace-pre-line">{listing.description}</p>
          )}

          {listing.previewMeta && (
            <div className="mt-6 border border-hairline rounded-card p-4">
              <h2 className="text-sm font-semibold mb-2">{fa.resourceFiles}</h2>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {(listing.previewMeta.files ?? []).map((file) => (
                  <li key={file.fileName}>
                    {file.fileName} · {Math.round(file.sizeBytes / 1024)} KB
                  </li>
                ))}
                {listing.previewMeta.pageCount != null && (
                  <li>صفحات: {listing.previewMeta.pageCount}</li>
                )}
              </ul>
            </div>
          )}

          <div className="mt-6">
            {soldOut ? (
              <Button disabled className="w-full">
                {fa.resourceSoldOut}
              </Button>
            ) : (
              <Button
                onClick={buy}
                disabled={buying}
                isLoading={buying}
                className="w-full"
              >
                {buying ? fa.loading : fa.resourceBuy}
              </Button>
            )}
            {error && <p className="text-xs text-coral-dark mt-2">{error}</p>}
            <p className="text-xs text-muted-foreground mt-2">
              {fa.paymentCopy}
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
