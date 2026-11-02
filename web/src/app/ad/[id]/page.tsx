'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatToman } from 'shared';
import { ErrorState, LoadingState } from '../../../components/StatusStates';
import fa from '../../../locales/fa';

type AdDetails = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
  user?: { name: string | null; username: string };
};

export default function AdDetailsPage({ params }: { params: { id: string } }) {
  const [ad, setAd] = useState<AdDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/ads/${encodeURIComponent(params.id)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('not found');
        setAd((await response.json()) as AdDetails);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [params.id]);

  if (loading) {
    return (
      <main className="p-4">
        <LoadingState />
      </main>
    );
  }
  if (error || !ad) {
    return (
      <main className="p-4">
        <ErrorState title={fa.adNotFound} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <article className="mx-auto max-w-2xl space-y-5">
        <nav>
          <Link href="/search" className="text-primary underline">
            {fa.search}
          </Link>
        </nav>
        <header className="space-y-2">
          <h1 className="break-words text-2xl font-bold">{ad.courseTitle}</h1>
          <p className="text-muted-foreground">
            {ad.user?.name || ad.user?.username}
          </p>
        </header>
        <section aria-label={fa.priceDetails} className="rounded-lg border p-4">
          <h2 className="text-lg font-semibold">{fa.priceDetails}</h2>
          <p>
            {fa.pricePerHour}: {formatToman(ad.pricePerHour)} / {fa.hour}
          </p>
          <p>
            {fa.delivery}:{' '}
            {fa.deliveryModes[ad.deliveryMode] || ad.deliveryMode}
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{fa.paymentVerification}</h2>
          <p>{fa.materialRights}</p>
          <p>{fa.reportHelp}</p>
        </section>
        <Link
          href={`/booking?id=${encodeURIComponent(ad.id)}`}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-primary-foreground underline"
        >
          {fa.requestClass}
        </Link>
      </article>
    </main>
  );
}
