'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useSearchParams } from 'next/navigation';
import { usePathname } from 'next/navigation';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pathname = usePathname();

  const { register, handleSubmit, reset } = useForm();

  const searchSchema = z.object({
    university: z.string().min(1, 'University is required'),
    course: z.string().min(1, 'Course title is required'),
  });

  const onSubmit = async (data: { university: string; course: string }) => {
    setLoading(true);
    setError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(
        `${apiUrl}/api/v1/ads?university=${encodeURIComponent(data.university)}&courseTitle=${encodeURIComponent(data.course)}`,
      );

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const results = await response.json();
      setResults(results);
    } catch (err) {
      setError('Search failed. Please try again.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-4xl mx-auto">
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
        </nav>

        <section className="mb-8">
          <h1 className="text-2xl font-bold mb-4">Search Tutors</h1>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">
                University
              </label>
              <select
                {...register('university', {
                  required: 'University is required',
                })}
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                <option value="">Select university</option>
                <option value="University of Tehran">
                  University of Tehran
                </option>
                <option value="Amirkabir University of Technology">
                  Amirkabir
                </option>
                <option value="Sharif University of Technology">Sharif</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Course Title
              </label>
              <input
                {...register('course', {
                  required: 'Course title is required',
                })}
                type="text"
                placeholder="e.g., Calculus II, Physics I"
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? 'Searching...' : 'Search Tutors'}
            </button>
          </form>
        </section>

        {results.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-medium">Results</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {results.map((ad) => (
                <div
                  key={ad.id}
                  className="group rounded-lg border p-4 hover:shadow-lg transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-medium">{ad.courseTitle}</h3>
                      <p className="text-sm text-muted-foreground">
                        {ad.user.name} – {ad.user.university}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold">
                        {Math.round(ad.pricePerHour / 10)} تومان
                      </p>
                      <p className="text-xs text-muted-foreground">per hour</p>
                    </div>
                  </div>
                  <Link
                    href={`/ad/${ad.id}`}
                    className="mt-3 inline-flex items-center gap-2 text-primary hover:underline"
                  >
                    Request Class
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="mt-8 pt-6 border-t text-center text-sm text-muted-foreground">
          <p>Press Enter to search, use arrow keys to navigate</p>
        </footer>
      </div>
    </main>
  );
}
