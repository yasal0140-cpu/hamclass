'use client';
import { apiBase } from '../../lib/api-url';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type Listing = {
  id: string;
  title: string;
  course: string;
  type: string;
  price: number;
  stock: number | null;
  status: string;
  previewMeta: { title: string; pageCount: number | null; files: { fileName: string; mimeType: string; sizeBytes: number }[] } | null;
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

export default function ResourceMarketPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('newest');
  const [availability, setAvailability] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = apiBase();
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (type) params.set('type', type);
    if (sort) params.set('sort', sort);
    if (availability === 'in_stock') params.set('availability', 'in_stock');
    setLoading(true);
    fetch(`${apiUrl}/api/v1/resources/search?${params.toString()}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        const data = (await response.json()) as { data: Listing[]; total: number };
        setListings(data.data);
        setTotal(data.total);
        setError(null);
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
  }, [q, type, sort, availability]);

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <nav className="mb-4">
          <Link href="/" className="text-sm text-muted-foreground hover:text-primary">
            {fa.backHome}
          </Link>
        </nav>
        <header className="mb-6">
          <h1 className="text-2xl font-bold">{fa.resourceMarket}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {fa.resourceMarketDescription}
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
          <div className="md:col-span-2">
            <Input
              aria-label={fa.search}
              placeholder={fa.searchButton}
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <Select aria-label={fa.resourceType} value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{fa.resourceType}</option>
            <option value="notes">{fa.resourceTypeNotes}</option>
            <option value="summary">{fa.resourceTypeSummary}</option>
            <option value="slides">{fa.resourceTypeSlides}</option>
            <option value="other">{fa.resourceTypeOther}</option>
          </Select>
          <Select aria-label={fa.sortBy} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">{fa.newest}</option>
            <option value="cheapest">{fa.cheapest}</option>
            <option value="price-desc">{fa.maxPrice}</option>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm mb-6">
          <input
            type="checkbox"
            checked={availability === 'in_stock'}
            onChange={(event) =>
              setAvailability(event.target.checked ? 'in_stock' : 'all')
            }
          />
          {fa.resourceStock}
        </label>

        {loading ? (
          <LoadingState title={fa.searching} />
        ) : error ? (
          <EmptyState title={error} />
        ) : listings.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.resourceEmpty} />
          </Card>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              {total} {fa.results}
            </p>
            <div className="space-y-4">
              {listings.map((listing) => (
                <Card key={listing.id} className="p-5 hover:shadow-md transition-shadow">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">
                        <Link
                          href={`/resource/${encodeURIComponent(listing.id)}`}
                          className="hover:text-primary"
                        >
                          {listing.title}
                        </Link>
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        {listing.course} · {typeLabels[listing.type] ?? listing.type}
                        {listing.university ? ` · ${listing.university.name}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {listing.seller?.name ?? ''}
                        {listing.previewMeta?.files?.length
                          ? ` · ${listing.previewMeta.files.length} فایل`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{formatToman(listing.price)}</span>
                      {listing.stock === 0 ? (
                        <span className="text-xs text-red-600">{fa.resourceSoldOut}</span>
                      ) : null}
                      <Button asChild size="sm">
                        <Link href={`/resource/${encodeURIComponent(listing.id)}`}>
                          {fa.resourceBuy}
                        </Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}

        <div className="mt-8">
          <Button asChild className="w-full">
            <Link href="/resource/create">{fa.resourceCreate}</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
