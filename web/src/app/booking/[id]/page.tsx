'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatToman, formatTehranTime } from 'shared';
import { ErrorState, LoadingState } from '../../../components/StatusStates';
import fa from '../../../locales/fa';
import { statusLabels } from '../../../components/StatusStates';

type BookingDetails = {
  id: string;
  status: keyof typeof statusLabels;
  startTime: string;
  endTime: string;
  priceTotal: number;
  ad?: { courseTitle: string };
};

export default function BookingDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const searchParams = useSearchParams();
  const [booking, setBooking] = useState<BookingDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      window.location.assign(
        `/login?returnTo=${encodeURIComponent(`/booking/${params.id}`)}`,
      );
      return;
    }

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/bookings/${encodeURIComponent(params.id)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('not found');
        setBooking((await response.json()) as BookingDetails);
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
  if (error || !booking) {
    return (
      <main className="p-4">
        <ErrorState title={fa.loadingError} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <article className="mx-auto max-w-2xl space-y-5">
        <h1 className="text-2xl font-bold">{fa.booking}</h1>
        <h2 className="text-lg font-semibold">{booking.ad?.courseTitle}</h2>
        <p role="status">
          {statusLabels[booking.status] || fa.stateStatus.pending}
        </p>
        <dl className="space-y-2">
          <div>
            <dt className="font-medium">{fa.startTime}</dt>
            <dd>
              <time dateTime={booking.startTime}>
                {formatTehranTime(new Date(booking.startTime))}
              </time>
            </dd>
          </div>
          <div>
            <dt className="font-medium">{fa.endTime}</dt>
            <dd>
              <time dateTime={booking.endTime}>
                {formatTehranTime(new Date(booking.endTime))}
              </time>
            </dd>
          </div>
          <div>
            <dt className="font-medium">{fa.amount}</dt>
            <dd>{formatToman(booking.priceTotal)}</dd>
          </div>
        </dl>
        {searchParams.get('success') === 'true' && (
          <p role="status" className="rounded border p-3">
            {fa.demoTransaction}
          </p>
        )}
        <p>{fa.paymentVerification}</p>
        <p>{fa.release}</p>
        <p>{fa.cancellation}</p>
        <p>{fa.dispute}</p>
        <Link href="/" className="inline-flex text-primary underline">
          {fa.backHome}
        </Link>
      </article>
    </main>
  );
}
