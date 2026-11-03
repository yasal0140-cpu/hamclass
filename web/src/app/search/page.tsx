'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { formatToman } from 'shared';
import { DirectionalIcon } from '@/components/AccessibilityPrimitives';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/StatusStates';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import fa from '@/locales/fa';

type SearchForm = { university: string; course: string };
type AdResult = {
  id: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: string;
  user: { name: string | null; university: string | null };
};

export default function SearchPage() {
  const [results, setResults] = useState<AdResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit } = useForm<SearchForm>();

  const onSubmit = async (data: SearchForm) => {
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(
        `${apiUrl}/api/v1/ads?university=${encodeURIComponent(data.university)}&courseTitle=${encodeURIComponent(data.course)}`,
      );
      if (!response.ok) throw new Error(fa.searchError);
      setResults((await response.json()) as AdResult[]);
    } catch {
      setError(fa.searchError);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl">
        <nav className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary"
          >
            <DirectionalIcon>←</DirectionalIcon>
            {fa.home}
          </Link>
        </nav>
        <section className="mb-8">
          <h1 className="mb-4 text-2xl font-bold">{fa.search}</h1>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={fa.university}
                id="search-university"
                {...register('university')}
                helper={fa.universitySearch}
              />
              <Input
                label={fa.course}
                id="search-course"
                {...register('course')}
                placeholder={fa.coursePlaceholder}
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full"
            >
              {loading ? fa.searching : fa.searchButton}
            </Button>
          </form>
        </section>

        {loading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="w-48 h-10" />
                <Skeleton className="flex-1 h-10" />
              </div>
            ))}
          </div>
        )}
        {error && <ErrorState title={error} />}
        {searched && !loading && !error && results.length === 0 && (
          <EmptyState title={fa.noResults} description={fa.searchError} />
        )}
        {results.length > 0 && (
          <section aria-labelledby="search-results-heading" className="space-y-4">
            <h2 id="search-results-heading" className="text-xl font-medium">
              {fa.results} ({results.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {results.map((ad) => (
                <Card key={ad.id} className="p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                      {(ad.user.name || 'آموزشگار').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold truncate">
                        {ad.user.name}
                      </h3>
                      <StatusBadge
                        status={ad.deliveryMode}
                        size="sm"
                      />
                    </div>
                  </div>
                  <h4 className="mb-2 text-lg font-medium line-clamp-2">
                    {ad.courseTitle}
                  </h4>
                  <p className="text-sm text-muted-foreground mb-4">
                    {ad.user.university || fa.university}
                  </p>
                  <div className="mt-auto flex items-center justify-between">
                    <span className="text-xl font-bold text-primary">
                      {formatToman(ad.pricePerHour)} / ساعت
                    </span>
                    <Link
                      href={`/ad/${encodeURIComponent(ad.id)}`}
                      className="text-primary hover:underline"
                    >
                      {fa.requestClass}
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
