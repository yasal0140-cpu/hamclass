'use client';
import { apiBase } from '../../../lib/api-url';
import { parseApiError } from '@/lib/api-error';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import fa from '@/locales/fa';

type ModerationListing = {
  id: string;
  title: string;
  course: string;
  type: string;
  price: number;
  status: string;
  moderationReason: string | null;
  seller: { id: string; name: string; username: string };
  files: { id: string; status: string; fileName: string; scanReason: string | null }[];
  _count: { resourceOrders: number };
  updatedAt: string;
};

const apiUrl = apiBase();

const FILTERS: { value: string; label: string }[] = [
  { value: 'published,hidden,rejected,draft,sold_out', label: 'همه' },
  { value: 'hidden,rejected', label: `${fa.resourceHide} / ${fa.stateStatus.rejected}` },
  { value: 'published', label: fa.stateStatus.published },
];

export default function AdminResourcesPage() {
  const [listings, setListings] = useState<ModerationListing[]>([]);
  const [statusFilter, setStatusFilter] = useState(FILTERS[0].value);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const controller = new AbortController();
    fetch(
      `${apiUrl}/api/v1/resources/moderation?status=${encodeURIComponent(statusFilter)}`,
      { credentials: 'include', signal: controller.signal },
    )
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        setListings((await response.json()) as ModerationListing[]);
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
  }, [statusFilter]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const act = async (listingId: string, action: 'hide' | 'reject' | 'restore') => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiUrl}/api/v1/resources/listings/${listingId}/${action}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action === 'restore' ? {} : { reason }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setActionId(null);
      setReason('');
      await load();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setBusy(false);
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
        <nav className="mb-4">
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-primary">
            {fa.dashboard}
          </Link>
        </nav>
        <h1 className="text-2xl font-bold mb-2">{fa.resourceModeration}</h1>
        {error && <p className="text-xs text-coral-dark mb-4">{error}</p>}

        <div className="flex flex-wrap gap-2 mb-6">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={`px-3 py-1.5 rounded-card text-sm border ${
                statusFilter === filter.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'border-hairline text-muted-foreground hover:bg-accent'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {listings.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.resourceEmpty} />
          </Card>
        ) : (
          <div className="space-y-4">
            {listings.map((listing) => (
              <Card key={listing.id} className="p-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">{listing.title}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {listing.course} · {listing.seller?.name ?? ''} ·{' '}
                      {listing._count.resourceOrders} {fa.resourceOrders}
                    </p>
                    {listing.moderationReason && (
                      <p className="text-xs text-red-600 mt-1">
                        {listing.moderationReason}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {listing.files
                        .map(
                          (file) =>
                            `${file.fileName}: ${fa.stateStatus[file.status as 'clean'] ?? file.status}`,
                        )
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-col items-start gap-2">
                    <StatusBadge status={listing.status} size="md" />
                    <div className="flex flex-wrap gap-2">
                      {['published', 'sold_out'].includes(listing.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActionId(listing.id);
                            setReason('');
                          }}
                        >
                          {fa.resourceHide} / {fa.resourceReject}
                        </Button>
                      )}
                      {['hidden', 'rejected'].includes(listing.status) && (
                        <Button
                          size="sm"
                          onClick={() => act(listing.id, 'restore')}
                          disabled={busy}
                        >
                          {fa.resourceRestore}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {actionId === listing.id && (
                  <div className="mt-4 border border-hairline rounded-card p-4 space-y-3">
                    <Input
                      label={fa.resourceReasonLabel}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder={fa.resourceReasonPlaceholder}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => act(listing.id, 'hide')}
                        disabled={busy || !reason.trim()}
                      >
                        {fa.resourceHide}
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => act(listing.id, 'reject')}
                        disabled={busy || !reason.trim()}
                      >
                        {fa.resourceReject}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setActionId(null)}
                      >
                        {fa.backHome}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {fa.resourceDownloadHint}
                    </p>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
