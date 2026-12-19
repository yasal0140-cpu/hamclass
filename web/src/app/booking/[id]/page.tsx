'use client';
import { apiBase } from '../../../lib/api-url';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatToman, formatTehranTime } from 'shared';
import { ErrorState, LoadingState } from '../../../components/StatusStates';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { parseApiError } from '../../../lib/api-error';
import {
  DEFAULT_PUBLIC_CONFIG,
  fetchPublicConfig,
  type PublicConfig,
} from '../../../lib/public-config';
import fa from '../../../locales/fa';
import { statusLabels } from '../../../components/StatusStates';

type BookingDetails = {
  id: string;
  status: string;
  startTime: string;
  endTime: string;
  priceTotal: number;
  learnerId?: string;
  tutorId?: string;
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

type PaymentDetails = {
  id: string;
  status: string;
  provider: string;
  amount: number;
  trackingCode?: string | null;
};

export default function BookingDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const searchParams = useSearchParams();
  const [booking, setBooking] = useState<BookingDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [publicConfig, setPublicConfig] =
    useState<PublicConfig>(DEFAULT_PUBLIC_CONFIG);
  const [payment, setPayment] = useState<PaymentDetails | null>(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [bookingAction, setBookingAction] = useState<
    'confirm' | 'decline' | 'accept-counter' | 'decline-counter' | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = apiBase();
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/profile/me`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const profile = (await response.json()) as { id?: string };
        if (profile.id) setCurrentUserId(profile.id);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((config) => {
      if (active) setPublicConfig(config);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadPayment = useCallback(() => {
    const apiUrl = apiBase();
    fetch(
      `${apiUrl}/api/v1/payments/booking/${encodeURIComponent(params.id)}`,
      { credentials: 'include' },
    )
      .then(async (response) => {
        if (!response.ok) {
          setPayment(null);
          return;
        }
        const text = await response.text();
        if (!text) {
          setPayment(null);
          return;
        }
        try {
          setPayment(JSON.parse(text) as PaymentDetails);
        } catch {
          setPayment(null);
        }
      })
      .catch(() => undefined);
  }, [params.id]);

  useEffect(() => {
    const apiUrl = apiBase();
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
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        setBooking((await response.json()) as BookingDetails);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : fa.loadingError,
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [params.id]);

  const loadEligibility = useCallback(() => {
    const apiUrl = apiBase();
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
      loadPayment();
    }
  }, [booking, loading, error, loadEligibility, loadPayment]);

  const actOnBooking = async (
    action: 'confirm' | 'decline' | 'accept-counter' | 'decline-counter',
  ) => {
    if (!booking) return;
    setBookingAction(action);
    setActionError(null);
    setActionMessage(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(
        `${apiUrl}/api/v1/bookings/${encodeURIComponent(booking.id)}/${action}`,
        { method: 'POST', credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.bookingFailed);
        setActionError(failure.message);
        return;
      }
      const updated = (await response.json()) as BookingDetails;
      setBooking(updated);
      setActionMessage(
        action === 'decline' || action === 'decline-counter'
          ? fa.bookingDeclined
          : fa.bookingAccepted,
      );
    } catch {
      setActionError(fa.bookingFailed);
    } finally {
      setBookingAction(null);
    }
  };

  const submitManualCardPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!booking) return;
    setPaying(true);
    setPaymentError(null);
    setPaymentMessage(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/payments/manual-card`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          trackingCode: trackingCode.trim() || undefined,
        }),
      });
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent(`/booking/${booking.id}`)}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.paymentFailed);
        setPaymentError(failure.message);
        return;
      }
      const submitted = (await response.json()) as PaymentDetails;
      setPayment(submitted);
      setTrackingCode('');
      setPaymentMessage(fa.manualCardSubmitted);
      const refresh = await fetch(
        `${apiUrl}/api/v1/bookings/${encodeURIComponent(booking.id)}`,
        { credentials: 'include' },
      );
      if (refresh.ok) {
        setBooking((await refresh.json()) as BookingDetails);
      }
    } catch {
      setPaymentError(fa.paymentFailed);
    } finally {
      setPaying(false);
    }
  };

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!eligibility) return;
    setSubmittingReview(true);
    setReviewMessage(null);
    setReviewError(null);
    try {
      const apiUrl = apiBase();
      const isEdit = Boolean(eligibility.reviewId);
      const response = await fetch(
        isEdit
          ? `${apiUrl}/api/v1/reviews/${eligibility.reviewId}`
          : `${apiUrl}/api/v1/reviews`,
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(
            isEdit
              ? {
                  rating,
                  comment: comment || undefined,
                }
              : {
                  bookingId: params.id,
                  tutorId: eligibility.tutorId,
                  rating,
                  comment: comment || undefined,
                },
          ),
        },
      );
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent(`/booking/${params.id}`)}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.reviewFailed);
        setReviewError(failure.message);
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
        <ErrorState title={error || fa.loadingError} />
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
        {searchParams.get('requested') === 'true' && (
          <p role="status" className="rounded border p-3">
            {fa.bookingRequestSubmitted}
          </p>
        )}
        {searchParams.get('paid') === 'true' && (
          <p role="status" className="rounded border p-3">
            {fa.bookingPaymentSuccess}
          </p>
        )}
        {booking.status === 'pending' &&
          currentUserId &&
          booking.tutorId === currentUserId && (
            <div className="space-y-2">
              {actionError && (
                <p role="alert" className="rounded border p-3 text-red-700">
                  {actionError}
                </p>
              )}
              {actionMessage && (
                <p role="status" className="rounded border p-3 text-green-700">
                  {actionMessage}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => void actOnBooking('confirm')}
                  isLoading={bookingAction === 'confirm'}
                  disabled={bookingAction !== null}
                >
                  {fa.acceptBooking}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void actOnBooking('decline')}
                  isLoading={bookingAction === 'decline'}
                  disabled={bookingAction !== null}
                >
                  {fa.declineBooking}
                </Button>
              </div>
            </div>
          )}
        {booking.status === 'counter_proposed' &&
          currentUserId &&
          booking.learnerId === currentUserId && (
            <div className="space-y-2">
              {actionError && (
                <p role="alert" className="rounded border p-3 text-red-700">
                  {actionError}
                </p>
              )}
              {actionMessage && (
                <p role="status" className="rounded border p-3 text-green-700">
                  {actionMessage}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => void actOnBooking('accept-counter')}
                  isLoading={bookingAction === 'accept-counter'}
                  disabled={bookingAction !== null}
                >
                  {fa.acceptCounter}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void actOnBooking('decline-counter')}
                  isLoading={bookingAction === 'decline-counter'}
                  disabled={bookingAction !== null}
                >
                  {fa.declineCounter}
                </Button>
              </div>
            </div>
          )}
        {booking.status === 'payment_submitted' && (
          <p role="status" className="rounded border p-3">
            {fa.manualCardAwaitingConfirmation}
          </p>
        )}
        {booking.status === 'confirmed' &&
          currentUserId &&
          booking.learnerId === currentUserId && (
            <section
              aria-labelledby="manual-payment-heading"
              className="space-y-3"
            >
              <h2 id="manual-payment-heading" className="text-lg font-semibold">
                {fa.manualCardTitle}
              </h2>
              <p>{fa.manualCardInstructions}</p>
              <dl className="space-y-2 rounded border p-3">
                <div>
                  <dt className="font-medium">{fa.cardNumber}</dt>
                  <dd dir="ltr" className="text-left font-mono sm:text-right">
                    {publicConfig.cardNumber}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">{fa.cardHolderName}</dt>
                  <dd>{publicConfig.cardHolderName}</dd>
                </div>
                <div>
                  <dt className="font-medium">{fa.amount}</dt>
                  <dd>{formatToman(booking.priceTotal)}</dd>
                </div>
              </dl>
              {payment?.provider === 'manual_card' &&
                payment.status === 'pending' && (
                  <p role="status" className="rounded border p-3">
                    {fa.manualCardPaymentPending}
                  </p>
                )}
              {payment?.provider === 'manual_card' &&
                payment.status === 'cancelled' && (
                  <p role="status" className="rounded border p-3">
                    {fa.manualCardPaymentCancelled}
                  </p>
                )}
              {paymentError && (
                <p role="alert" className="rounded border p-3 text-red-700">
                  {paymentError}
                </p>
              )}
              {paymentMessage && (
                <p role="status" className="rounded border p-3 text-green-700">
                  {paymentMessage}
                </p>
              )}
              <form
                onSubmit={submitManualCardPayment}
                className="space-y-3"
                noValidate
              >
                <Input
                  id="manual-card-tracking"
                  label={fa.manualCardTrackingLabel}
                  placeholder={fa.manualCardTrackingPlaceholder}
                  value={trackingCode}
                  onChange={(event) => setTrackingCode(event.target.value)}
                  maxLength={255}
                  dir="ltr"
                />
                <Button type="submit" isLoading={paying} disabled={paying}>
                  {fa.manualCardPaidButton}
                </Button>
              </form>
            </section>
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
