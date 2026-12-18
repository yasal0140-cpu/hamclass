'use client';
import { apiBase } from '../../lib/api-url';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { Pagination } from '@/components/ui/Pagination';
import UniversityPicker from '@/components/UniversityPicker';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type SearchParams = {
  university?: string;
  courseTitle?: string;
  topics?: string;
  deliveryMode?: string;
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
  sort?: 'newest' | 'cheapest' | 'highest-rated';
  page?: string;
  limit?: string;
};

type SearchForm = {
  university: string;
  courseTitle: string;
  topics: string;
  deliveryMode: string;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  sort: 'newest' | 'cheapest' | 'highest-rated';
};

type AdResult = {
  id: string;
  courseTitle: string;
  normalizedCourseTitle: string | null;
  pricePerHour: number;
  deliveryMode: string;
  user: {
    name: string | null;
    university: string | null;
    rating: number;
    reviewCount: number;
  };
  university: { name: string } | null;
};

type SearchResponse = {
  data: AdResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const DELIVERY_MODES = [
  { value: '', label: fa.pleaseChoose },
  { value: 'online', label: fa.online },
  { value: 'in_person', label: fa.inPerson },
  { value: 'both', label: fa.either },
];

const SORT_OPTIONS = [
  { value: 'newest', label: fa.newest ?? 'جدیدترین' },
  { value: 'cheapest', label: fa.cheapest ?? 'ارزان‌ترین' },
  { value: 'highest-rated', label: fa.highestRated ?? 'بیشترین امتیاز' },
];

const MIN_RATING_OPTIONS = [
  { value: '', label: fa.pleaseChoose },
  { value: '4.5', label: '۴.۵ و بالاتر' },
  { value: '4', label: '۴ و بالاتر' },
  { value: '3.5', label: '۳.۵ و بالاتر' },
  { value: '3', label: '۳ و بالاتر' },
];

export default function SearchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [results, setResults] = useState<AdResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<SearchForm>({
    defaultValues: {
      university: searchParams.get('university') || '',
      courseTitle: searchParams.get('courseTitle') || '',
      topics: searchParams.get('topics') || '',
      deliveryMode: searchParams.get('deliveryMode') || '',
      minPrice: searchParams.get('minPrice') || '',
      maxPrice: searchParams.get('maxPrice') || '',
      minRating: searchParams.get('minRating') || '',
      sort: (searchParams.get('sort') as SearchForm['sort']) || 'newest',
    },
  });

  const apiUrl = apiBase();

  const buildQueryString = useCallback((params: SearchParams): string => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '' && value !== null) {
        sp.set(key, String(value));
      }
    });
    return sp.toString();
  }, []);

  const onSubmit = async (data: SearchForm) => {
    setLoading(true);
    setError(null);
    setSearched(true);

    const params: SearchParams = {
      university: data.university || undefined,
      courseTitle: data.courseTitle || undefined,
      topics: data.topics || undefined,
      deliveryMode: data.deliveryMode || undefined,
      minPrice: data.minPrice || undefined,
      maxPrice: data.maxPrice || undefined,
      minRating: data.minRating || undefined,
      sort: data.sort,
      page: '1',
      limit: '12',
    };

    try {
      const queryString = buildQueryString(params);
      const response = await fetch(`${apiUrl}/api/v1/ads?${queryString}`);
      if (!response.ok) {
        const failure = await parseApiError(response, fa.searchError);
        throw new Error(failure.message);
      }

      const result: SearchResponse = await response.json();
      setResults(result.data);
      setPagination({
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });

      router.push(`/search?${queryString}`, { scroll: false });
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.searchError,
      );
      setResults([]);
      setPagination({ total: 0, page: 1, limit: 12, totalPages: 1 });
    } finally {
      setLoading(false);
    }
  };

  const handlePageChange = async (page: number) => {
    const currentParams = Object.fromEntries(searchParams.entries());
    const params: SearchParams = {
      ...currentParams,
      page: String(page),
    } as SearchParams;

    setLoading(true);
    setError(null);

    try {
      const queryString = buildQueryString(params);
      const response = await fetch(`${apiUrl}/api/v1/ads?${queryString}`);
      if (!response.ok) {
        const failure = await parseApiError(response, fa.searchError);
        throw new Error(failure.message);
      }

      const result: SearchResponse = await response.json();
      setResults(result.data);
      setPagination({
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });

      router.push(`/search?${queryString}`, { scroll: false });
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.searchError,
      );
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSortChange = (sort: SearchForm['sort']) => {
    setValue('sort', sort);
    const data = watch();
    onSubmit({ ...data, sort });
  };

  const handleClearFilters = () => {
    reset({
      university: '',
      courseTitle: '',
      topics: '',
      deliveryMode: '',
      minPrice: '',
      maxPrice: '',
      minRating: '',
      sort: 'newest',
    });
    router.push('/search', { scroll: false });
    setResults([]);
    setSearched(false);
    setPagination({ total: 0, page: 1, limit: 12, totalPages: 1 });
  };

  const hasActiveFilters = () => {
    const values = watch();
    return !!(
      values.university ||
      values.courseTitle ||
      values.topics ||
      values.deliveryMode ||
      values.minPrice ||
      values.maxPrice ||
      values.minRating
    );
  };

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-6xl">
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
          <p className="text-muted-foreground mb-6">{fa.searchDescription}</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <UniversityPicker
                id="search-university"
                label={fa.university}
                value={watch('university')}
                onChange={(universityId) =>
                  setValue('university', universityId, {
                    shouldValidate: false,
                  })
                }
                allOption={fa.allUniversities ?? 'همه دانشگاه‌ها'}
              />
              <Input
                label={fa.course}
                id="search-course"
                {...register('courseTitle')}
                placeholder={fa.coursePlaceholder}
              />
              <Input
                label={fa.topics ?? 'موضوعات'}
                id="search-topics"
                {...register('topics')}
                placeholder={fa.topicsPlaceholder ?? 'موضوعات مرتبط...'}
              />
              <Select
                label={fa.delivery}
                id="search-delivery"
                {...register('deliveryMode')}
              >
                {DELIVERY_MODES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:grid sm:grid-cols-2 sm:gap-4">
                <Input
                  label={fa.minPrice ?? 'حداقل قیمت (تومان)'}
                  id="search-min-price"
                  type="number"
                  {...register('minPrice', { valueAsNumber: undefined })}
                  placeholder="۱۰۰"
                />
                <Input
                  label={fa.maxPrice ?? 'حداکثر قیمت (تومان)'}
                  id="search-max-price"
                  type="number"
                  {...register('maxPrice', { valueAsNumber: undefined })}
                  placeholder="۱۰۰۰۰۰۰"
                />
              </div>
              <Select
                label={fa.minRating ?? 'حداقل امتیاز'}
                id="search-min-rating"
                {...register('minRating')}
              >
                {MIN_RATING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
              <Select
                label={fa.sortBy ?? 'مرتب‌سازی'}
                id="search-sort"
                {...register('sort')}
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Button type="submit" disabled={loading} className="flex-1">
                {loading ? fa.searching : fa.searchButton}
              </Button>
              {hasActiveFilters() && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearFilters}
                  className="flex-1"
                >
                  {fa.clearFilters ?? 'حذف فیلترها'}
                </Button>
              )}
            </div>
          </form>
        </section>

        {loading && (
          <div className="space-y-4" role="status" aria-live="polite">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="w-48 h-10" />
                <Skeleton className="flex-1 h-10" />
              </div>
            ))}
          </div>
        )}

        {error && <ErrorState title={error} />}

        {searched && !loading && !error && results.length === 0 && (
          <EmptyState
            title={fa.noResults}
            description={
              fa.noResultsDescription ??
              'با تغییر فیلترها یا عبارت جست‌وجو، نتیجه بیشتری پیدا کنید.'
            }
            action={
              <Button variant="outline" onClick={handleClearFilters}>
                {fa.clearFilters ?? 'حذف فیلترها'}
              </Button>
            }
          />
        )}

        {results.length > 0 && (
          <>
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-sm text-muted-foreground">
                {fa.results} ({pagination.total})
              </p>
              <Select
                value={pagination.page.toString()}
                onChange={(e) => handlePageChange(parseInt(e.target.value, 10))}
                className="w-auto sm:w-40"
              >
                {Array.from({ length: pagination.totalPages }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>
                    صفحه {i + 1}
                  </option>
                ))}
              </Select>
            </div>

            <section
              aria-labelledby="search-results-heading"
              className="space-y-4"
            >
              <h2 id="search-results-heading" className="sr-only">
                {fa.results}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {results.map((ad) => (
                  <Card
                    key={ad.id}
                    className="p-5 hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                        {(ad.user.name || 'آموزشگار').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">
                          {ad.user.name}
                        </h3>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={ad.deliveryMode} size="sm" />
                          {ad.user.rating > 0 && (
                            <span className="text-sm text-amber-600 flex items-center gap-1">
                              ★ {ad.user.rating.toFixed(1)}
                              <span className="text-muted-foreground">
                                ({ad.user.reviewCount})
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <h4 className="mb-2 text-lg font-medium line-clamp-2 flex-1">
                      {ad.courseTitle}
                    </h4>
                    <p className="text-sm text-muted-foreground mb-4 flex-1">
                      {ad.university?.name ||
                        ad.user.university ||
                        fa.university}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-4 border-t">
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

              {pagination.totalPages > 1 && (
                <Pagination
                  page={pagination.page}
                  pageSize={pagination.limit}
                  total={pagination.total}
                  onPageChange={handlePageChange}
                />
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
