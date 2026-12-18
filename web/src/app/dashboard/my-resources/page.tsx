'use client';
import { apiBase } from '../../../lib/api-url';
import { parseApiError } from '@/lib/api-error';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import fa from '@/locales/fa';

type Listing = {
  id: string;
  title: string;
  course: string;
  type: string;
  price: number;
  stock: number | null;
  status: string;
  moderationReason: string | null;
  commissionSnapshot: number;
  createdAt: string;
  fileCount: number;
  orderCount: number;
};

type SellerOrder = {
  id: string;
  status: string;
  price: number;
  sellerShare: number;
  commission: number;
  createdAt: string;
  resource: { id: string; title: string; course: string };
};

const apiUrl = apiBase();

export default function MyResourcesPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [earnings, setEarnings] = useState({ pending: 0, orderCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const listingsResponse = await fetch(
      `${apiUrl}/api/v1/resources/listings/mine`,
      { credentials: 'include' },
    );
    if (listingsResponse.status === 401) {
      window.location.assign(
        `/login?returnTo=${encodeURIComponent('/dashboard/my-resources')}`,
      );
      return;
    }
    if (!listingsResponse.ok) {
      const failure = await parseApiError(listingsResponse, fa.loadingError);
      throw new Error(failure.message);
    }
    setListings((await listingsResponse.json()) as Listing[]);

    const ordersResponse = await fetch(
      `${apiUrl}/api/v1/resources/listings/orders/mine`,
      { credentials: 'include' },
    );
    if (!ordersResponse.ok) {
      const failure = await parseApiError(ordersResponse, fa.loadingError);
      throw new Error(failure.message);
    }
    const ordersData = (await ordersResponse.json()) as {
      orders: SellerOrder[];
      earnings: { pending: number; orderCount: number };
    };
    setOrders(ordersData.orders);
    setEarnings(ordersData.earnings);
  }, []);

  useEffect(() => {
    load()
      .catch((requestError: unknown) =>
        setError(
          requestError instanceof Error ? requestError.message : fa.loadingError,
        ),
      )
      .finally(() => setLoading(false));
  }, [load]);

  const act = async (path: string) => {
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/api/v1/resources/${path}`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      await load();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  const remove = async (listingId: string) => {
    setError(null);
    try {
      const response = await fetch(
        `${apiUrl}/api/v1/resources/listings/${listingId}`,
        { method: 'DELETE', credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      await load();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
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
        <h1 className="text-2xl font-bold mb-2">{fa.resourceMyResources}</h1>
        {error && <p className="text-xs text-coral-dark mb-4">{error}</p>}

        <Card className="p-4 mb-6 flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{fa.resourceEarnings}</p>
            <p className="text-lg font-bold">{formatToman(earnings.pending)}</p>
          </div>
          <div className="text-left">
            <p className="text-sm text-muted-foreground">{fa.resourceOrders}</p>
            <p className="text-lg font-bold">{earnings.orderCount}</p>
          </div>
        </Card>

        {listings.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.resourceEmpty} />
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/resource/create">{fa.resourceCreate}</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {listings.map((listing) => (
              <Card key={listing.id} className="p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">{listing.title}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {listing.course} · {formatToman(listing.price)} ·{' '}
                      {fa.resourceCommissionLabel} {listing.commissionSnapshot}%
                    </p>
                    {listing.moderationReason && (
                      <p className="text-xs text-red-600 mt-1">
                        {listing.moderationReason}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={listing.status} size="md" />
                  <div className="flex flex-wrap gap-2 text-sm">
                    {listing.status === 'draft' || listing.status === 'rejected' ? (
                      <Button size="sm" onClick={() => act(`listings/${listing.id}/publish`)}>
                        {fa.resourcePublish}
                      </Button>
                    ) : null}
                    {listing.status === 'published' ? (
                      <Button size="sm" variant="outline" onClick={() => act(`listings/${listing.id}/unpublish`)}>
                        {fa.resourceUnpublish}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => remove(listing.id)}>
                      {fa.resourceDelete}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {listing.fileCount} {fa.resourceFiles} · {listing.orderCount}{' '}
                  {fa.resourceOrders}
                  {listing.stock !== null ? ` · ${listing.stock} موجود` : ''}
                </p>
              </Card>
            ))}
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/resource/create">{fa.resourceCreate}</Link>
              </Button>
            </div>
          </div>
        )}

        {orders.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-bold mb-4">{fa.resourceOrders}</h2>
            <div className="space-y-3">
              {orders.map((order) => (
                <Card key={order.id} className="p-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm">{order.resource?.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.createdAt).toLocaleDateString('fa-IR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span>{formatToman(order.sellerShare)}</span>
                      <span className="text-xs text-muted-foreground">
                        {fa.resourceSellerShare}
                      </span>
                      <StatusBadge status={order.status} size="sm" />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
