'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatTehranTime, formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type ReceivedBooking = {
  id: string;
  status: string;
  startTime: string;
  endTime: string;
  priceTotal: number;
  message?: string | null;
  counterStartTime?: string | null;
  counterEndTime?: string | null;
  counterPrice?: number | null;
  learner?: { id: string; name: string | null; username: string };
  ad?: { id: string; courseTitle: string };
};

export default function RequestsReceivedPage() {
  const [bookings, setBookings] = useState<ReceivedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const meResponse = await fetch(`${apiUrl}/api/v1/profile/me`, {
        credentials: 'include',
      });
      if (meResponse.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/dashboard/requests-received')}`,
        );
        return;
      }
      if (!meResponse.ok) {
        const failure = await parseApiError(meResponse, fa.loadingError);
        throw new Error(failure.message);
      }
      const me = (await meResponse.json()) as { id: string };
      const response = await fetch(
        `${apiUrl}/api/v1/bookings/inbox/tutor/${encodeURIComponent(me.id)}`,
        { credentials: 'include' },
      );
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/dashboard/requests-received')}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setBookings((await response.json()) as ReceivedBooking[]);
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

  const act = async (bookingId: string, action: 'confirm' | 'decline') => {
    setActingId(bookingId);
    setActionError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/bookings/${encodeURIComponent(bookingId)}/${action}`,
        { method: 'POST', credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.bookingFailed);
        throw new Error(failure.message);
      }
      await load();
    } catch (requestError: unknown) {
      setActionError(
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

  if (error) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <ErrorState
          title={error}
          action={
            <Button className="mt-4" onClick={() => void load()}>
              {fa.tryAgain}
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-2xl font-bold mb-6">{fa.requestsReceived}</h1>
        {actionError && (
          <p role="alert" className="mb-4 text-sm text-coral-dark">
            {actionError}
          </p>
        )}
        {bookings.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.requestsReceivedEmpty} />
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/dashboard/my-ads">{fa.myAds}</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const learnerName =
                booking.learner?.name ||
                booking.learner?.username ||
                '—';
              return (
                <Card key={booking.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">
                        {booking.ad?.courseTitle || '—'}
                      </h2>
                      <p className="text-sm text-muted-foreground mt-1">
                        {fa.learnerLabel}: {learnerName}
                      </p>
                    </div>
                    <StatusBadge status={booking.status} size="md" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-muted-foreground">
                        {fa.startTime}:{' '}
                      </span>
                      <time dateTime={booking.startTime}>
                        {formatTehranTime(new Date(booking.startTime))}
                      </time>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        {fa.endTime}:{' '}
                      </span>
                      <time dateTime={booking.endTime}>
                        {formatTehranTime(new Date(booking.endTime))}
                      </time>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        {fa.amount}:{' '}
                      </span>
                      {formatToman(booking.priceTotal)}
                    </div>
                  </div>
                  {booking.message && (
                    <p className="text-sm text-muted-foreground">
                      {booking.message}
                    </p>
                  )}
                  {booking.status === 'counter_proposed' && (
                    <div className="rounded-card border border-hairline bg-gold-tint p-3 text-sm space-y-1">
                      <p className="font-medium">{fa.counterProposal}</p>
                      {booking.counterPrice != null && (
                        <p>
                          {fa.counterPrice}: {formatToman(booking.counterPrice)}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {booking.status === 'pending' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => void act(booking.id, 'confirm')}
                          disabled={actingId !== null}
                          isLoading={actingId === booking.id}
                        >
                          {fa.acceptBooking}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void act(booking.id, 'decline')}
                          disabled={actingId !== null}
                          isLoading={actingId === booking.id}
                        >
                          {fa.declineBooking}
                        </Button>
                      </>
                    )}
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/booking/${encodeURIComponent(booking.id)}`}>
                        {fa.viewDetails}
                      </Link>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
