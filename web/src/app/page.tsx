import Link from 'next/link';
import { formatToman } from 'shared';
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import fa from '@/locales/fa';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiBase } from '@/lib/api-url';

export const dynamic = 'force-dynamic';

type FeaturedAd = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
  user: { name: string | null; username?: string } | null;
};

async function fetchFeaturedAds(): Promise<FeaturedAd[]> {
  try {
    const response = await fetch(
      `${apiBase()}/api/v1/ads?limit=3&sort=newest`,
      { cache: 'no-store' },
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      data?: FeaturedAd[];
    };
    return Array.isArray(payload.data) ? payload.data.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export default async function Home() {
  const featuredAds = await fetchFeaturedAds();
  return (
    <main className="min-h-screen bg-background" id="main-content">
      {/* Hero */}
      <section className="container mx-auto px-4 py-12 text-center">
        <div className="mx-auto max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary mb-4">
            {fa.featureSearch}
          </span>
          <h1 className="mb-6 text-4xl md:text-5xl font-extrabold tracking-tight">
            یادگیری با همراهی مدرس
          </h1>
          <p className="mb-8 text-lg text-muted-foreground max-w-md mx-auto">
            برای درس خود مدرس مناسب را پیدا کنید.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/search">{fa.search}</Link>
            </Button>
            <Button variant="outline" asChild size="lg" className="w-full sm:w-auto">
              <Link href="/ad/create">{fa.postAd}</Link>
            </Button>
            <Button variant="gold" asChild size="lg" className="w-full sm:w-auto">
              <Link href="/resource">{fa.resourceMarket}</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="container mx-auto px-4 py-12 bg-muted/30">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-10 text-3xl font-bold text-center">{fa.homeIntro}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className="flex flex-col items-center gap-4 text-center p-6 rounded-card border border-border bg-background"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  {step === 1 && <CheckCircle2 className="h-6 w-6" />}
                  {step === 2 && <ArrowRight className="h-6 w-6" />}
                  {step === 3 && <Lightbulb className="h-6 w-6" />}
                </div>
                <h3 className="text-lg font-semibold">{step === 1 ? 'یافتن مدرس' : step === 2 ? 'درخواست کلاس' : 'شروع کلاس'}</h3>
                <p className="text-sm text-muted-foreground">
                  {step === 1
                    ? 'درس مورد نظرتان را پیدا کنید و مدرس را انتخاب کنید.'
                    : step === 2
                    ? 'درخواست کلاس را ارسال کنید و زمان را تنظیم کنید.'
                    : 'پس از پذیرش مدرس، پرداخت و شروع کلاس را پیگیری کنید.'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured ads */}
      <section className="container mx-auto px-4 py-12">
        <div className="flex flex-col md:flex-row justify-between items-end mb-8 gap-4">
          <div>
            <h2 className="text-2xl font-bold">{fa.tutoringAds}</h2>
            <p className="text-muted-foreground">
              جدیدترین و محبوب‌ترین آگهی‌های تدریس
            </p>
          </div>
          <Link
            href="/search"
            className="text-sm font-medium text-primary hover:underline"
          >
            نمایش همه {fa.search}
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredAds.length === 0 && (
            <Card className="p-5 col-span-full text-center text-muted-foreground">
              {fa.noResultsDescription}
            </Card>
          )}
          {featuredAds.map((ad) => (
            <Card key={ad.id} className="p-5 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                  {(ad.user?.name || ad.user?.username || 'مدرس').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold truncate">
                    {ad.user?.name || ad.user?.username || 'مدرس'}
                  </h3>
                  <StatusBadge status={ad.deliveryMode} size="sm" />
                </div>
              </div>
              <h4 className="mb-2 text-lg font-medium">{ad.courseTitle}</h4>
              <div className="mt-auto flex items-center justify-between">
                <span className="text-xl font-bold">
                  {formatToman(ad.pricePerHour)} / ساعت
                </span>
                <Link
                  href={`/ad/${ad.id}`}
                  className="text-primary hover:underline"
                >
                  مشاهده
                  <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 py-16 rounded-card border border-border bg-primary">
        <div className="mx-auto max-w-3xl text-center text-primary-foreground">
          <h2 className="mb-4 text-3xl font-bold">
            آیا مدرس هستید؟
          </h2>
          <p className="mb-8 text-lg">
            آگهی خود را ثبت کنید و دانش‌آموزان را پیدا کنید.
          </p>
          <Button asChild size="lg">
            <Link href="/ad/create">{fa.postAd}</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
