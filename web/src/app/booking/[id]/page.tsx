'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useSearchParams, useRouter } from 'next/navigation';

export default function BookingPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const adId = searchParams.get('id') || '';

  const { register, handleSubmit } = useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ad, setAd] = useState<any>(null);

  const bookingSchema = z.object({
    startTime: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), 'Valid start time required'),
    endTime: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), 'Valid end time required'),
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
        setError('Failed to load ad details');
      }
    };

    fetchAd();
  }, [adId]);

  const onSubmit = async (data: { startTime: string; endTime: string }) => {
    try {
      bookingSchema.parse(data);
      setLoading(true);
      setError(null);

      const token =
        typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (!token) {
        setError('Please sign in to book a class');
        setLoading(false);
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

      const start = new Date(data.startTime);
      const end = new Date(data.endTime);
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
          startTime: data.startTime,
          endTime: data.endTime,
        }),
      });

      if (!bookingResponse.ok) {
        const result = await bookingResponse.json();
        throw new Error(result.error || 'Failed to create booking');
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
        throw new Error(result.error || 'Failed to create payment');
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
        throw new Error(result.error || 'Failed to confirm payment');
      }

      setError(null);
      router.push(`/booking/${booking.id}?success=true`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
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
            Home
          </Link>

          <span className="ml-4 text-sm text-muted-foreground">/ Booking</span>
        </nav>

        {ad && (
          <section className="mb-6 p-4 rounded-lg border bg-muted/50">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-lg font-medium">{ad.courseTitle}</h2>
                <p className="text-sm text-muted-foreground">
                  {ad.university} • {ad.deliveryMode.replace('_', ' ')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  {Math.round(pricePerHour / 10)} تومان
                </p>
                <p className="text-xs text-muted-foreground">per hour</p>
              </div>
            </div>
          </section>
        )}

        <section className="mb-8">
          <h1 className="text-2xl font-bold mb-4">
            Book a Class{ad ? ': ' + ad.courseTitle : ''}
          </h1>

          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Start Time
              </label>
              <input
                {...register('startTime', {
                  required: 'Start time is required',
                })}
                type="datetime-local"
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">End Time</label>
              <input
                {...register('endTime', { required: 'End time is required' })}
                type="datetime-local"
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
              <p className="text-xs text-muted-foreground mt-1">
                Duration will be calculated automatically
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Price Details
              </label>
              <div className="grid grid-cols-2 gap-2 text-right">
                <div>
                  <p className="text-sm font-medium">Price per hour</p>
                  <p className="text-2xl font-bold">
                    {Math.round(pricePerHour / 10)} تومان
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium">12% Commission</p>
                  <p className="text-lg text-muted-foreground">
                    ~{Math.round((pricePerHour * 0.12) / 10)} تومان
                  </p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? 'Booking...' : 'Request Class'}
            </button>
          </form>
        </section>

        <footer className="mt-8 pt-6 border-t text-center text-sm text-muted-foreground">
          <p>
            Cancellation policy: Full refund if canceled ≥24 hours before class
            start.
          </p>
        </footer>
      </div>
    </main>
  );
}
