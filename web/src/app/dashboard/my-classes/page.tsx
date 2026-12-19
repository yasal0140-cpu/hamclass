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

type ClassBooking = {
  id: string;
  status: string;
  startTime: string;
  endTime: string;
  priceTotal: number;
  learner?: { id: string; name: string | null; username: string };
  tutor?: { id: string; name: string | null; username: string };
  ad?: { id: string; courseTitle: string; user?: { name: string | null; username: string } };
  learnerId?: string;
  tutorId?: string;
};

const CLASS_STATUSES = [
  'confirmed',
  'payment_pending',
  'payment_submitted',
  'paid',
  'completed',
  'disputed',
];

export default function MyClassesPage() {
  const [bookings, setBookings] = useState<ClassBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
          `/login?returnTo=${encodeURIComponent('/dashboard/my-classes')}`,
        );
        return;
      }
      if (!meResponse.ok) {
        const failure = await parseApiError(meResponse, fa.loadingError);
        throw new Error(failure.message);
      }
      const me = (await meResponse.json()) as { id: string };
      const [learnerResponse, tutorResponse] = await Promise.all([
        fetch(
          `${apiUrl}/api/v1/bookings/my/learner/${encodeURIComponent(me.id)}`,
          { credentials: 'include' },
        ),
        fetch(
          `${apiUrl}/api/v1/bookings/my/tutor/${encodeURIComponent(me.id)}`,
          { credentials: 'include' },
        ),
      ]);
      if (learnerResponse.status === 401 || tutorResponse.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/dashboard/my-classes')}`,
        );
        return;
      }
      if (!learnerResponse.ok) {
        const failure = await parseApiError(learnerResponse, fa.loadingError);
        throw new Error(failure.message);
      }
      if (!tutorResponse.ok) {
        const failure = await parseApiError(tutorResponse, fa.loadingError);
        throw new Error(failure.message);
      }
      const learnerBookings =
        (await learnerResponse.json()) as ClassBooking[];
      const tutorBookings = (await tutorResponse.json()) as ClassBooking[];
      const combined = new Map<string, ClassBooking>();
      for (const booking of [...learnerBookings, ...tutorBookings]) {
        if (CLASS_STATUSES.includes(booking.status)) {
          combined.set(booking.id, {
            ...booking,
            learnerId: booking.learnerId ?? me.id,
          });
        }
      }
      setBookings(Array.from(combined.values()));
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
        <h1 className="text-2xl font-bold mb-6">{fa.myClasses}</h1>
        {bookings.length === 0 ? (
          <Card className="p-12 text-center">
            <EmptyState title={fa.myClassesEmpty} />
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link href="/search">{fa.search}</Link>
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const counterpart = booking.learner
                ? `${fa.learnerLabel}: ${
                    booking.learner.name || booking.learner.username
                  }`
                : booking.ad?.user
                  ? `${fa.tutorLabel}: ${
                      booking.ad.user.name || booking.ad.user.username
                    }`
                  : '';
              return (
                <Card key={booking.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">
                        {booking.ad?.courseTitle || '—'}
                      </h2>
                      {counterpart && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {counterpart}
                        </p>
                      )}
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
                  <div>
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
