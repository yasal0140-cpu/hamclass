import Link from 'next/link';
import { formatToman } from 'shared';
import { ErrorState, LoadingState } from '../../../components/StatusStates';
import fa from '../../../locales/fa';

type TutorSummary = {
  id: string;
  name: string | null;
  username: string;
  biography: string | null;
  rating: number;
  reviewCount: number;
};

type RelatedAd = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
};

type AdDetails = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
  city: string | null;
  university: { name: string };
  user: TutorSummary;
  status: string;
  viewCount: number;
  createdAt: string;
  reviews: { id: string; rating: number; comment: string | null }[];
};

type PageProps = {
  params: { id: string };
};

async function fetchAdDetail(adId: string): Promise<AdDetails | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  const response = await fetch(
    `${apiUrl}/api/v1/ads/${encodeURIComponent(adId)}`,
    { cache: 'no-store' },
  );
  if (!response.ok) return null;
  return (await response.json()) as AdDetails;
}

async function fetchRelatedAds(
  adId: string,
  universityId: string,
  courseTitle: string,
): Promise<RelatedAd[]> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  const response = await fetch(
    `${apiUrl}/api/v1/ads?courseTitle=${encodeURIComponent(courseTitle)}`,
    { cache: 'no-store' },
  );
  if (!response.ok) return [];
  const ads = (await response.json()) as RelatedAd[];
  return ads.filter((ad) => ad.id !== adId).slice(0, 4);
}

export default async function AdDetailsPage({
  params,
}: PageProps) {
  const ad = await fetchAdDetail(params.id);

  if (!ad) {
    return (
      <main className="p-4">
        <ErrorState title={fa.adNotFound} />
      </main>
    );
  }

  if (ad.status !== 'published') {
    return (
      <main className="p-4">
        <ErrorState title={fa.adNotFound} />
      </main>
    );
  }

  const relatedAds = await fetchRelatedAds(
    ad.id,
    ad.university.name,
    ad.courseTitle,
  );

  const metadataTitle = `${ad.courseTitle} - ${ad.user.username} - ${fa.appName}`;
  const metadataDescription = `${
    ad.user.biography || ''
  } | ${ad.courseTitle} | ${formatToman(ad.pricePerHour)} / ${fa.hour}`;

  return (
    <main className="min-h-screen bg-background p-4">
      <article className="mx-auto max-w-2xl space-y-5">
        <nav>
          <Link href="/search" className="text-primary underline">
            {fa.search}
          </Link>
        </nav>
        <header className="space-y-2">
          <h1 className="break-words text-2xl font-bold">
            {ad.courseTitle}
          </h1>
          <p className="text-muted-foreground">
            {ad.user.name || ad.user.username}
          </p>
          <p className="text-xs text-muted-foreground">
            {ad.university.name}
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
          {ad.city && (
            <p>{fa.university}: {ad.city}</p>
          )}
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{fa.tutorSummary || 'مدرس'}</h2>
          <div className="rounded-lg border p-4 flex gap-4 items-start">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium">
              {(ad.user.name || ad.user.username).charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <h3 className="font-medium">{ad.user.name || ad.user.username}</h3>
              {ad.user.biography && (
                <p className="text-sm text-muted-foreground mt-1">
                  {ad.user.biography}
                </p>
              )}
              <div className="flex items-center gap-1 mt-2 text-sm">
                <span className="text-yellow-500">★</span>
                <span>{ad.user.rating.toFixed(1)}</span>
                <span className="text-muted-foreground ml-1">
                  ({ad.user.reviewCount} نظر)
                </span>
              </div>
            </div>
          </div>
          {ad.reviews.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-md font-semibold">{fa.courseReviews}</h4>
              {ad.reviews.map((review) => (
                <div key={review.id} className="border-b pb-2 last:border-0">
                  <p className="text-sm">{review.comment || 'بدون نظر'}</p>
                  <p className="text-xs text-muted-foreground">
                    {review.rating}/{5}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
        {relatedAds.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">آگهی‌های مرتبط</h2>
            <div className="grid grid-cols-2 gap-4">
              {relatedAds.map((related) => (
                <article
                  key={related.id}
                  className="rounded-lg border p-3"
                >
                  <Link
                    href={`/ad/${related.id}`}
                    className="text-primary hover:underline"
                  >
                    {related.courseTitle}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatToman(related.pricePerHour)} / {fa.hour}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{fa.report}</h2>
          <Link
            href={`/report?targetType=ad&targetId=${ad.id}`}
            className="inline-block rounded-lg border px-4 py-2 text-sm hover:bg-muted"
          >
            {fa.reportHelp}
          </Link>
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

export async function generateMetadata({ params }: PageProps) {
  return {
    title: `${params.id} - ${fa.appName}`,
    description: fa.adNotFound,
  };
}
