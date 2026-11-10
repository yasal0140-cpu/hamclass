import Link from 'next/link';
import { formatToman } from 'shared';
import { ArrowRight, Star, MapPin, Clock } from 'lucide-react';
import { DirectionalIcon } from '@/components/AccessibilityPrimitives';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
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
      <main className="p-4" id="main-content">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold">{fa.adNotFound}</h1>
          <Link href="/search" className="text-primary hover:underline mt-4 inline-block">
            {fa.backHome}
          </Link>
        </Card>
      </main>
    );
  }

  if (ad.status !== 'published') {
    return (
      <main className="p-4" id="main-content">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold">{fa.adNotFound}</h1>
          <Link href="/search" className="text-primary hover:underline mt-4 inline-block">
            {fa.backHome}
          </Link>
        </Card>
      </main>
    );
  }

  const relatedAds = await fetchRelatedAds(ad.id, ad.courseTitle);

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
                <p className="text-xs text-muted-foreground">
                  {ad.university?.name}
                </p>
              </div>
              <div className="flex gap-2">
                <StatusBadgeInline status={ad.deliveryMode} />
                <span className="text-xl font-bold text-primary">
                  {formatToman(ad.pricePerHour)} / ساعت
                </span>
              </div>
            </div>
          </header>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Tutor summary */}
              <Card className="p-5">
                <h2 className="mb-4 text-lg font-semibold">{fa.tutorSummary}</h2>
                <div className="flex gap-4 items-start">
                  <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center text-lg font-medium">
                    {(ad.user.name || ad.user.username).charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold">{ad.user.name || ad.user.username}</h3>
                    {ad.user.biography && (
                      <p className="text-sm text-muted-foreground mt-2">
                        {ad.user.biography}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-4 text-sm">
                      <Star className="h-4 w-4 text-yellow-500" />
                      <span className="font-medium">{ad.user.rating.toFixed(1)}</span>
                      <span className="text-muted-foreground ml-1">
                        ({ad.user.reviewCount} نظر)
                      </span>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Reviews */}
              {ad.reviews.length > 0 && (
                <Card className="p-5">
                  <h2 className="mb-4 text-lg font-semibold">{fa.courseReviews}</h2>
                  <div className="space-y-4">
                    {ad.reviews.map((review) => (
                      <div key={review.id} className="border-b pb-4 last:border-0">
                        <p className="text-sm">{review.comment || 'بدون نظر'}</p>
                        <div className="flex items-center gap-1 mt-1 text-xs">
                          <Star className="h-3 w-3 text-yellow-500" />
                          <span>{review.rating}/{5}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Related ads */}
              {relatedAds.length > 0 && (
                <Card className="p-5">
                  <h2 className="mb-4 text-lg font-semibold">
                    آگهی‌های مرتبط
                  </h2>
                  <div className="grid grid-cols-2 gap-4">
                    {relatedAds.map((related) => (
                      <article key={related.id} className="p-4 rounded-card border border-border">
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
                <h2 className="mb-4 text-lg font-semibold">{fa.priceDetails}</h2>
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{fa.delivery}: {fa.deliveryModes[ad.deliveryMode] || ad.deliveryMode}</span>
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
                    <Button
                      asChild
                      className="w-full mt-4"
                    >
                      <Link
                        href={`/booking?id=${encodeURIComponent(ad.id)}`}
                        className="flex items-center justify-center"
                      >
                        {fa.requestClass}
                      </Link>
                    </Button>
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

function StatusBadgeInline({ status }: { status: string }) {
  const variants: Record<string, string> = {
    online: 'bg-blue-100 text-blue-700 border-blue-200',
    in_person: 'bg-purple-100 text-purple-700 border-purple-200',
    both: 'bg-green-100 text-green-700 border-green-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium border ${variants[status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
      {status}
    </span>
  );
}

export async function generateMetadata({ params }: PageProps) {
  return {
    title: `${params.id} - ${fa.appName}`,
    description: fa.adNotFound,
  };
}
