'use client';
import { apiBase } from '../../../lib/api-url';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatToman, formatTehranTime } from 'shared';
import { DeletedState, LoadingState } from '../../../components/StatusStates';
import { parseApiError } from '../../../lib/api-error';
import fa from '../../../locales/fa';

type PublicProfile = {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  university: string | null;
  major: string | null;
  biography: string | null;
  activeAds: {
    id: string;
    courseTitle: string;
    pricePerHour: number;
    deliveryMode: string;
  }[];
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: string;
  }[];
  averageRating: number;
  reviewCount: number;
};

export default function ProfilePage({ params }: { params: { id: string } }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = apiBase();
    const controller = new AbortController();

    fetch(`${apiUrl}/api/v1/profile/${encodeURIComponent(params.id)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await parseApiError(response, fa.profileNotFound);
          throw new Error(failure.message);
        }
        setProfile((await response.json()) as PublicProfile);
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

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="min-h-screen p-4">
        <div className="mx-auto max-w-md text-center">
          <DeletedState title={error || fa.profileNotFound} />
          <Link href="/" className="text-primary hover:underline">
            {fa.backHome}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-3xl">
        <nav className="mb-6">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.backHome}
          </Link>
        </nav>

        <section className="mb-8">
          <h1 className="text-2xl font-bold">
            {profile.name || profile.username}
          </h1>
          {profile.avatarUrl && (
            <img
              src={profile.avatarUrl}
              alt={profile.name || profile.username}
              className="w-20 h-20 rounded-full object-cover mb-3 border"
            />
          )}
          <p className="text-muted-foreground">@{profile.username}</p>
          {profile.university && (
            <p className="text-sm text-muted-foreground">
              {profile.university}
            </p>
          )}
          {profile.major && (
            <p className="text-sm text-muted-foreground">{profile.major}</p>
          )}
          {profile.biography && <p className="mt-4">{profile.biography}</p>}
          <div className="mt-4 flex gap-6 text-sm">
            <p>
              <strong>{profile.averageRating || '—'}</strong> {fa.averageRating}
            </p>
            <p>
              <strong>{profile.reviewCount}</strong> {fa.reviews}
            </p>
            <p>
              <strong>{profile.activeAds.length}</strong> {fa.activeAds}
            </p>
          </div>
        </section>

        {profile.activeAds.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-xl font-bold">{fa.tutoringAds}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {profile.activeAds.map((ad) => (
                <article key={ad.id} className="rounded-lg border p-4">
                  <h3 className="font-medium">{ad.courseTitle}</h3>
                  <p>
                    {formatToman(ad.pricePerHour)} / {fa.hour}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {fa.deliveryModes[ad.deliveryMode] || ad.deliveryMode}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}

        {profile.reviews.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold">{fa.reviews}</h2>
            <div className="space-y-4">
              {profile.reviews.map((review) => (
                <article key={review.id} className="rounded-lg border p-4">
                  <p aria-label={`${fa.rating}: ${review.rating} از ۵`}>
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </p>
                  {review.comment && <p className="mt-2">{review.comment}</p>}
                  <time
                    dateTime={review.createdAt}
                    className="text-sm text-muted-foreground"
                  >
                    {formatTehranTime(new Date(review.createdAt))}
                  </time>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
