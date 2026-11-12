'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatToman, formatTehranTime } from 'shared';
import { ErrorState, LoadingState } from '../../../components/StatusStates';
import { Button } from '../../../components/ui/Button';
import { Textarea } from '../../../components/ui/Textarea';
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

type Eligibility = {
  eligible: boolean;
  reason: string | null;
  tutorId: string;
  reviewId?: string;
  rating?: number;
  editDeadline?: string;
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
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/bookings/${encodeURIComponent(params.id)}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign(
            `/login?returnTo=${encodeURIComponent(`/booking/${params.id}`)}`,
          );
          return;
        }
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

  const loadEligibility = useCallback(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    fetch(
      `${apiUrl}/api/v1/reviews/eligibility/${encodeURIComponent(params.id)}`,
      { credentials: 'include' },
    )
      .then(async (response) => {
        if (!response.ok) {
          setEligibility(null);
          return;
        }
        setEligibility((await response.json()) as Eligibility);
      })
      .catch(() => setEligibility(null));
  }, [params.id]);

  useEffect(() => {
    if (booking && !loading && !error) {
      loadEligibility();
    }
  }, [booking, loading, error, loadEligibility]);

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!eligibility) return;
    setSubmittingReview(true);
    setReviewMessage(null);
    setReviewError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const isEdit = Boolean(eligibility.reviewId);
      const response = await fetch(
        isEdit
          ? `${apiUrl}/api/v1/reviews/${eligibility.reviewId}`
          : `${apiUrl}/api/v1/reviews`,
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            bookingId: params.id,
            tutorId: eligibility.tutorId,
            rating,
            comment: comment || undefined,
          }),
        },
      );
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent(`/booking/${params.id}`)}`,
        );
        return;
      }
      if (!response.ok) {
        setReviewError(fa.reviewFailed);
        return;
      }
      setReviewMessage(isEdit ? fa.reviewUpdated : fa.reviewSubmitted);
      loadEligibility();
    } catch {
      setReviewError(fa.reviewFailed);
    } finally {
      setSubmittingReview(false);
    }
  };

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

        {eligibility && (
          <section aria-labelledby="review-heading" className="space-y-2">
            <h2 id="review-heading" className="text-lg font-semibold">
              {fa.rateClass}
            </h2>
            {reviewMessage && (
              <p role="status" className="rounded border p-3 text-green-700">
                {reviewMessage}
              </p>
            )}
            {reviewError && (
              <p role="alert" className="rounded border p-3 text-red-700">
                {reviewError}
              </p>
            )}
            {eligibility.reviewId && eligibility.editDeadline && (
              <p>
                {fa.reviewAlreadySubmitted}{' '}
                {new Date(eligibility.editDeadline) > new Date() && (
                  <span>
                    {fa.reviewEditDeadline}:{' '}
                    <time dateTime={eligibility.editDeadline}>
                      {formatTehranTime(new Date(eligibility.editDeadline))}
                    </time>
                  </span>
                )}
              </p>
            )}
            {eligibility.eligible && (
              <form onSubmit={submitReview} className="space-y-3" noValidate>
                <fieldset>
                  <legend className="mb-1 block font-medium">
                    {fa.ratingLabel}
                  </legend>
                  <div className="flex gap-3">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <label key={value} className="flex items-center gap-1">
                        <input
                          type="radio"
                          name="rating"
                          value={value}
                          checked={rating === value}
                          onChange={() => setRating(value)}
                        />
                        <span>{value}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Textarea
                  id="review-comment"
                  label={fa.reviewComment}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  maxLength={1000}
                />
                <Button type="submit" disabled={submittingReview}>
                  {submittingReview ? '...' : fa.rateClassPrompt}
                </Button>
              </form>
            )}
            {!eligibility.eligible &&
              !eligibility.reviewId &&
              eligibility.reason === 'not_completed' && (
                <p className="text-muted-foreground">{fa.reviewNotEligible}</p>
              )}
          </section>
        )}

        <Link href="/" className="inline-flex text-primary underline">
          {fa.backHome}
        </Link>
      </article>
    </main>
  );
}
