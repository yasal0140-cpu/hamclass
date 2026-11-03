'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import fa from '../../../locales/fa';

type University = {
  id: string;
  name: string;
  isActive: boolean;
  aliases: { name: string }[];
  _count: { ads: number };
};

export default function AdminUniversitiesPage() {
  const [universities, setUniversities] = useState<University[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mergeSource, setMergeSource] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState<string>();
  const [mergeReason, setMergeReason] = useState('');
  const [merging, setMerging] = useState(false);
  const [mergeSuccess, setMergeSuccess] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/universities`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok) throw new Error(fa.loadingError);
        setUniversities((await response.json()) as University[]);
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
  }, []);

  const startMerge = (id: string) => {
    setMergeSource(id);
    setMergeTarget('');
    setMergeReason('');
    setMergeSuccess(null);
  };

  const cancelMerge = () => {
    setMergeSource(null);
    setMergeTarget('');
    setMergeReason('');
  };

  const submitMerge = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mergeSource || !mergeTarget || !mergeReason.trim()) return;
    setMerging(true);
    setError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(
        `${apiUrl}/api/v1/universities/${encodeURIComponent(mergeSource)}/merge`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetId: mergeTarget,
            reason: mergeReason.trim(),
          }),
        },
      );
      if (!response.ok) throw new Error(fa.mergeFailed);
      setMergeSuccess(fa.mergeSuccess);
      setMergeSource(null);
      setMergeTarget('');
      setMergeReason('');
    } catch {
      setError(fa.mergeFailed);
    } finally {
      setMerging(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4">
        <div className="mx-auto max-w-md text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <p className="mt-4">{fa.loading}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-4xl">
        <nav className="mb-6 flex items-center gap-2">
          <Link href="/" className="text-primary hover:underline">
            {fa.home}
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{fa.adminUniversities}</span>
        </nav>
        <h1 className="text-2xl font-bold mb-6">{fa.adminUniversities}</h1>

        {error && (
          <p role="alert" className="text-red-700 mb-6">
            {error}
          </p>
        )}

        {mergeSuccess && (
          <p role="status" className="text-green-700 mb-6">
            {mergeSuccess}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b bg-muted text-muted-foreground">
                <th className="p-3">{fa.universityList}</th>
                <th className="p-3">{fa.statusActive}</th>
                <th className="p-3">{fa.mergeInto}</th>
              </tr>
            </thead>
            <tbody>
              {universities.map((uni) => (
                <tr key={uni.id} className="border-b">
                  <td className="p-3">
                    {uni.name}
                    {uni._count.ads > 0 && (
                      <span className="text-xs text-muted-foreground ml-2">
                        ({uni._count.ads} {fa.tutoringAds})
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-xs ${
                      uni.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {uni.isActive ? fa.statusActive : fa.statusInactive}
                    </span>
                  </td>
                  <td className="p-3">
                    {uni.isActive && universities.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => startMerge(uni.id)}
                        className="text-sm text-primary hover:underline"
                      >
                        {fa.mergeButton}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {uni.isActive ? '—' : fa.statusInactive}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {universities.length === 0 && (
          <p className="text-muted-foreground mt-6">{fa.noUniversities}</p>
        )}

        {mergeSource && (
          <div className="mt-8 rounded-lg border p-6 bg-muted/50">
            <h2 className="text-lg font-bold mb-4">{fa.mergeButton}</h2>
            <form onSubmit={submitMerge} className="space-y-4 max-w-md">
              <div>
                <label className="block text-sm font-medium mb-2">
                  {fa.mergeInto}
                </label>
                <select
                  value={mergeTarget || ''}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="w-full rounded-lg border p-2"
                >
                  <option value="">{fa.mergeTargetPlaceholder}</option>
                  {universities
                    .filter((u) => u.id !== mergeSource && u.isActive)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  {fa.mergeReason}
                </label>
                <textarea
                  value={mergeReason}
                  onChange={(e) => setMergeReason(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border p-2"
                  required
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={merging || !mergeTarget || !mergeReason.trim()}
                  className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
                >
                  {merging ? fa.loading : fa.mergeButton}
                </button>
                <button
                  type="button"
                  onClick={cancelMerge}
                  className="rounded-lg border px-4 py-2 text-muted-foreground hover:bg-muted"
                >
                {fa.optional}
                </button>
              </div>
            </form>
          </div>
        )}

        <Link
          href="/dashboard"
          className="mt-8 inline-block text-primary hover:underline"
        >
          {fa.dashboard}
        </Link>
      </div>
    </main>
  );
}
