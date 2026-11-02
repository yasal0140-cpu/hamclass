'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { formatToman } from 'shared';
import { DirectionalIcon } from '../../components/AccessibilityPrimitives';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../../components/StatusStates';
import fa from '../../locales/fa';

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
    <main className="min-h-screen bg-background p-4">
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
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div>
              <label
                htmlFor="search-university"
                className="mb-1 block text-sm font-medium"
              >
                {fa.university}
              </label>
              <select
                id="search-university"
                {...register('university')}
                required
                className="w-full rounded-lg border border-border p-2"
              >
                <option value="">{fa.selectUniversity}</option>
                {fa.universityOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="search-course"
                className="mb-1 block text-sm font-medium"
              >
                {fa.course}
              </label>
              <input
                id="search-course"
                {...register('course')}
                type="text"
                required
                minLength={1}
                placeholder={fa.coursePlaceholder}
                className="w-full rounded-lg border border-border p-2"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
            >
              {loading ? fa.searching : fa.searchButton}
            </button>
          </form>
        </section>

        {loading && <LoadingState />}
        {error && <ErrorState title={error} />}
        {searched && !loading && !error && results.length === 0 && (
          <EmptyState />
        )}
        {results.length > 0 && (
          <section
            aria-labelledby="search-results-heading"
            className="space-y-4"
          >
            <h2 id="search-results-heading" className="text-xl font-medium">
              {fa.results}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((ad) => (
                <article key={ad.id} className="rounded-lg border p-4">
                  <h3
                    className="truncate-inline max-w-full text-lg font-medium"
                    title={ad.courseTitle}
                  >
                    {ad.courseTitle}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {ad.user.name} — {ad.user.university}
                  </p>
                  <p className="mt-2 text-xl font-bold">
                    {formatToman(ad.pricePerHour)}
                  </p>
                  <Link
                    href={`/ad/${encodeURIComponent(ad.id)}`}
                    className="mt-3 inline-flex rounded text-primary underline"
                  >
                    {fa.requestClass}
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
