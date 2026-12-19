import { apiBase } from '../../../lib/api-url';
import Link from 'next/link';
import { formatToman } from 'shared';
import { Star, MapPin, Clock } from 'lucide-react';
import { DirectionalIcon } from '@/components/AccessibilityPrimitives';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import fa from '@/locales/fa';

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
  description: string | null;
  topics: string | null;
  level: string | null;
  availabilityText: string | null;
  pricePerHour: number;
  deliveryMode: string;
  city: string | null;
  university: { name: string } | null;
  user: TutorSummary;
  status: string;
  viewCount: number;
  createdAt: string;
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    createdAt?: string;
  }[];
};

type PageProps = {
  params: { id: string };
};

async function fetchAdDetail(adId: string): Promise<AdDetails | null> {
  try {
    const apiUrl = apiBase();
    const response = await fetch(
      `${apiUrl}/api/v1/ads/${encodeURIComponent(adId)}`,
      { cache: 'no-store' },
    );
    if (!response.ok) return null;
    return (await response.json()) as AdDetails;
  } catch {
    return null;
  }
}

async function fetchRelatedAds(
  adId: string,
  courseTitle: string,
): Promise<RelatedAd[]> {
  try {
    const apiUrl = apiBase();
    const response = await fetch(
      `${apiUrl}/api/v1/ads?courseTitle=${encodeURIComponent(courseTitle)}`,
      { cache: 'no-store' },
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as
      | { data?: RelatedAd[] }
      | RelatedAd[];
    const ads = Array.isArray(payload) ? payload : payload.data ?? [];
    return ads.filter((ad) => ad.id !== adId).slice(0, 4);
  } catch {
    return [];
  }
}

function statusNotice(status: string): string | null {
  if (status === 'published') return null;
  if (status === 'paused') return fa.adPausedNotice;
  if (status === 'hidden') return fa.adHiddenNotice;
  return fa.adNotPublishedNotice;
}

export default async function AdDetailsPage({ params }: PageProps) {
  const ad = await fetchAdDetail(params.id);

  if (!ad) {
    return (
      <main className="p-4" id="main-content">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold">{fa.adNotFound}</h1>
          <Link
            href="/search"
            className="text-primary hover:underline mt-4 inline-block"
          >
            {fa.backHome}
          </Link>
        </Card>
      </main>
    );
  }

  const relatedAds = await fetchRelatedAds(ad.id, ad.courseTitle);
  const notice = statusNotice(ad.status);
  const isPublished = ad.status === 'published';

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <nav className="mb-6">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary"
          >
            <DirectionalIcon>←</DirectionalIcon>
            {fa.home}
          </Link>
        </nav>

        <article className="space-y-6">
          <header className="space-y-2">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold break-words">
                  {ad.courseTitle}
                </h1>
                <p className="text-muted-foreground">
                  {ad.user.name || ad.user.username}
                </p>
                {ad.university?.name && (
                  <p className="text-xs text-muted-foreground">
                    {ad.university.name}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={ad.deliveryMode} size="sm" />
                <span className="text-xl font-bold text-primary">
                  {formatToman(ad.pricePerHour)} / ساعت
                </span>
              </div>
            </div>
            {notice && (
              <div
                role="status"
                className="rounded-card border border-hairline bg-gold-tint p-3 text-sm text-gold-ink flex flex-wrap items-center gap-2"
              >
                <StatusBadge status={ad.status} size="sm" />
                <span>{notice}</span>
              </div>
            )}
          </header>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Ad details */}
              <Card className="p-5 space-y-3">
                <h2 className="text-lg font-semibold">
                  {fa.descriptionLabel}
                </h2>
                {ad.description ? (
                  <p className="text-sm whitespace-pre-line leading-7">
                    {ad.description}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {fa.noItemsYet}
                  </p>
                )}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-hairline text-sm">
                  {ad.topics && (
                    <div>
                      <dt className="text-muted-foreground">
                        {fa.topicsLabel}
                      </dt>
                      <dd>{ad.topics}</dd>
                    </div>
                  )}
                  {ad.level && (
                    <div>
                      <dt className="text-muted-foreground">
                        {fa.levelLabel}
                      </dt>
                      <dd>{ad.level}</dd>
                    </div>
                  )}
                  {ad.availabilityText && (
                    <div>
                      <dt className="text-muted-foreground">
                        {fa.availabilityLabel}
                      </dt>
                      <dd>{ad.availabilityText}</dd>
                    </div>
                  )}
                  {ad.city && (
                    <div>
                      <dt className="text-muted-foreground">
                        {fa.cityLabel}
                      </dt>
                      <dd>{ad.city}</dd>
                    </div>
                  )}
                </dl>
              </Card>

              {/* Tutor summary */}
              <Card className="p-5">
                <h2 className="mb-4 text-lg font-semibold">
                  {fa.tutorSummary}
                </h2>
                <div className="flex gap-4 items-start">
                  <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center text-lg font-medium">
                    {(ad.user.name || ad.user.username).charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold">
                      {ad.user.name || ad.user.username}
                    </h3>
                    {ad.user.biography && (
                      <p className="text-sm text-muted-foreground mt-2">
                        {ad.user.biography}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-4 text-sm">
                      <Star className="h-4 w-4 text-yellow-500" />
                      <span className="font-medium">
                        {ad.user.rating.toFixed(1)}
                      </span>
                      <span className="text-muted-foreground ml-1">
                        ({ad.user.reviewCount} نظر)
                      </span>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Reviews */}
              <Card className="p-5">
                <h2 className="mb-4 text-lg font-semibold">
                  {fa.courseReviews}
                </h2>
                {ad.reviews.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {fa.noReviewsYet}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {ad.reviews.map((review) => (
                      <div
                        key={review.id}
                        className="border-b pb-4 last:border-0 last:pb-0"
                      >
                        <p className="text-sm">
                          {review.comment || 'بدون نظر'}
                        </p>
                        <div className="flex items-center gap-1 mt-1 text-xs">
                          <Star className="h-3 w-3 text-yellow-500" />
                          <span>
                            {review.rating}/{5}
                          </span>
                          {review.createdAt && (
                            <span className="text-muted-foreground ms-2">
                              {new Date(review.createdAt).toLocaleDateString(
                                'fa-IR',
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Related ads */}
              {relatedAds.length > 0 && (
                <Card className="p-5">
                  <h2 className="mb-4 text-lg font-semibold">
                    آگهی‌های مرتبط
                  </h2>
                  <div className="grid grid-cols-2 gap-4">
                    {relatedAds.map((related) => (
                      <article
                        key={related.id}
                        className="p-4 rounded-card border border-border"
                      >
                        <Link
                          href={`/ad/${related.id}`}
                          className="text-primary hover:underline"
                        >
                          {related.courseTitle}
                        </Link>
                        <p className="text-sm text-muted-foreground mt-2">
                          {formatToman(related.pricePerHour)} / ساعت
                        </p>
                      </article>
                    ))}
                  </div>
                </Card>
              )}
            </div>

            {/* Sticky Request Class card (mobile: bottom, desktop: sidebar) */}
            <div className="lg:sticky lg:top-6">
              <Card className="p-5 shadow-sm">
                <h2 className="mb-4 text-lg font-semibold">
                  {fa.priceDetails}
                </h2>
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      {fa.delivery}:{' '}
                      {(fa.deliveryModes as Record<string, string>)[
                        ad.deliveryMode
                      ] || ad.deliveryMode}
                    </span>
                  </div>
                  {ad.city && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">{ad.city}</span>
                    </div>
                  )}
                  <div className="pt-4 border-t border-border">
                    <p className="text-xs text-muted-foreground mb-2">
                      {fa.pricePerHour}
                    </p>
                    <div className="text-2xl font-bold text-primary">
                      {formatToman(ad.pricePerHour)} / ساعت
                    </div>
                    {isPublished ? (
                      <Button asChild className="w-full mt-4">
                        <Link
                          href={`/booking?id=${encodeURIComponent(ad.id)}`}
                          className="flex items-center justify-center"
                        >
                          {fa.requestClass}
                        </Link>
                      </Button>
                    ) : (
                      <Button disabled className="w-full mt-4">
                        {fa.requestClass}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          </section>

          {/* Report action */}
          <section className="mt-8">
            <h2 className="mb-4 text-lg font-semibold">{fa.report}</h2>
            <Link
              href={`/report?targetType=ad&targetId=${ad.id}`}
              className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted"
            >
              {fa.reportHelp}
            </Link>
          </section>
        </article>
      </div>
    </main>
  );
}

export async function generateMetadata({ params }: PageProps) {
  const ad = await fetchAdDetail(params.id);
  if (!ad) {
    return {
      title: `${fa.adNotFound} - ${fa.appName}`,
      description: fa.adNotFound,
    };
  }
  return {
    title: `${ad.courseTitle} - ${fa.appName}`,
    description:
      ad.description?.slice(0, 160) || fa.adDetailsDescription,
  };
}
