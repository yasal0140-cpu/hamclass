'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useSearchParams, useRouter } from 'next/navigation';
import { formatToman, tehranDateTimeToUtc } from 'shared';
import JalaliDateInput from '../../components/JalaliDateInput';
import fa from '../../locales/fa';

type BookingForm = {
  startDate: string;
  startClock: string;
  endDate: string;
  endClock: string;
};

export default function BookingRequest() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const adId = searchParams.get('id') || '';

  const { register, handleSubmit, setValue } = useForm<BookingForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ad, setAd] = useState<any>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const bookingSchema = z.object({
    startDate: z.string().min(1, fa.dateInvalid),
    startClock: z.string().min(1, fa.dateInvalid),
    endDate: z.string().min(1, fa.dateInvalid),
    endClock: z.string().min(1, fa.dateInvalid),
  });

  useEffect(() => {
    const fetchAd = async () => {
      if (!adId) return;
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(`${apiUrl}/api/v1/ads/${adId}`);
        if (response.ok) {
          const adData = await response.json();
          setAd(adData);
        }
      } catch (err) {
        setError(fa.adNotFound);
      }
    };

    fetchAd();
  }, [adId]);

  const onSubmit = async (data: BookingForm) => {
    try {
      bookingSchema.parse(data);
      const startTime = tehranDateTimeToUtc(data.startDate, data.startClock);
      const endTime = tehranDateTimeToUtc(data.endDate, data.endClock);
      setLoading(true);
      setError(null);

      const token =
        typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (!token) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent(`/booking?id=${adId}`)}`,
        );
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

      const start = new Date(startTime);
      const end = new Date(endTime);
      const hours = Math.ceil(
        (end.getTime() - start.getTime()) / (1000 * 60 * 60),
      );
      const pricePerHour = ad?.pricePerHour || 500000;
      const priceTotal = pricePerHour * hours;
      const commission = Math.round(priceTotal * 0.12);
      const tutorShare = priceTotal - commission;

      const bookingResponse = await fetch(`${apiUrl}/api/v1/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          learnerId: (() => {
            const u = localStorage.getItem('user');
            return u ? JSON.parse(u).id : '';
          })(),
          adId,
          startTime,
          endTime,
        }),
      });

      if (!bookingResponse.ok) {
        const result = await bookingResponse.json();
        throw new Error(fa.bookingFailed);
      }

      const booking = await bookingResponse.json();

      const paymentResponse = await fetch(`${apiUrl}/api/v1/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: booking.id,
          type: 'class',
          amount: priceTotal,
          commission,
          tutorShare,
          provider: 'fake',
        }),
      });

      if (!paymentResponse.ok) {
        const result = await paymentResponse.json();
        throw new Error(fa.paymentVerification);
      }

      const payment = await paymentResponse.json();

      const confirmResponse = await fetch(
        `${apiUrl}/api/v1/payments/${payment.id}/confirm`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            providerRef: 'fake_' + payment.id,
          }),
        },
      );

      if (!confirmResponse.ok) {
        const result = await confirmResponse.json();
        throw new Error(fa.paymentVerification);
      }

      setError(null);
      router.push(`/booking/${booking.id}?success=true`);
    } catch (err) {
      setError(
        err instanceof z.ZodError
          ? err.issues[0]?.message || fa.bookingFailed
          : fa.bookingFailed,
      );
    } finally {
      setLoading(false);
    }
  };

  const pricePerHour = ad?.pricePerHour || 500000;
  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto">
        <nav className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M10 9v6l4 2V9L10 9zM3 5v14c0 1 1 2 2 2h14c1 0 2-1 2-2V5l-2 1-1-2-2-1H5l-1 2-2-1H3Z" />
            </svg>
            {fa.home}
          </Link>

          <span className="ms-4 text-sm text-muted-foreground">
            / {fa.booking}
          </span>
        </nav>

        {ad && (
          <section className="mb-6 p-4 rounded-lg border bg-muted/50">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-lg font-medium">{ad.courseTitle}</h2>
                <p className="text-sm text-muted-foreground">
                  {ad.university} •{' '}
                  {fa.deliveryModes[ad.deliveryMode] || ad.deliveryMode}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  {formatToman(pricePerHour)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fa.pricePerHour}
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="mb-8">
          <h1 className="text-2xl font-bold mb-4">
            {fa.requestClass}
            {ad ? `: ${ad.courseTitle}` : ''}
          </h1>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded border-s-4 border-red-700 bg-red-50 p-3 text-red-900"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <JalaliDateInput
                id="booking-start-date"
                label={fa.startDate}
                value={startDate}
                onChange={(date) => {
                  setStartDate(date);
                  setValue('startDate', date);
                }}
              />
            </div>

            <div>
              <label
                htmlFor="booking-start-time"
                className="mb-1 block text-sm font-medium"
              >
                {fa.startTime}
              </label>
              <input
                id="booking-start-time"
                {...register('startClock', { required: true })}
                type="time"
                required
                className="w-full rounded-lg border border-border p-2"
              />
            </div>
            <div>
              <JalaliDateInput
                id="booking-end-date"
                label={fa.endDate}
                value={endDate}
                onChange={(date) => {
                  setEndDate(date);
                  setValue('endDate', date);
                }}
              />
            </div>
            <div>
              <label
                htmlFor="booking-end-time"
                className="mb-1 block text-sm font-medium"
              >
                {fa.endTime}
              </label>
              <input
                id="booking-end-time"
                {...register('endClock', { required: true })}
                type="time"
                required
                className="w-full rounded-lg border border-border p-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {fa.durationAuto}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                {fa.priceDetails}
              </label>
              <div className="grid grid-cols-2 gap-2 text-right">
                <div>
                  <p className="text-sm font-medium">{fa.pricePerHour}</p>
                  <p className="text-2xl font-bold">
                    {formatToman(pricePerHour)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium">
                    {fa.commission.split('؛')[0]}
                  </p>
                  <p className="text-lg text-muted-foreground">
                    {formatToman(Math.round(pricePerHour * 0.12))}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? fa.loading : fa.requestClass}
            </button>
            <p className="text-sm text-muted-foreground">
              {fa.paymentVerification}
            </p>
            <p className="text-sm text-muted-foreground">
              {fa.demoTransaction}
            </p>
            <p className="text-sm text-muted-foreground">{fa.release}</p>
            <p className="text-sm text-muted-foreground">{fa.dispute}</p>
            <p className="text-sm text-muted-foreground">{fa.reportHelp}</p>
          </form>
        </section>

        <footer className="mt-8 pt-6 border-t text-center text-sm text-muted-foreground">
          <p>{fa.cancelTerms}</p>
        </footer>
      </div>
    </main>
  );
}
