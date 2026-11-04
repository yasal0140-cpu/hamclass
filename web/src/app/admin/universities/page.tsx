'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, X, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import fa from '@/locales/fa';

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
  const [rejectOpen, setRejectOpen] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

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

  const openReject = (id: string, name: string) => {
    setRejectOpen({ id, name });
    setRejectReason('');
  };

  const closeReject = () => {
    setRejectOpen(null);
    setRejectReason('');
  };

  const submitReject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rejectOpen?.id || !rejectReason.trim()) return;
    setRejecting(true);
    setError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(
        `${apiUrl}/api/v1/universities/suggestions/${encodeURIComponent(rejectOpen.id)}/reject`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        },
      );
      if (!response.ok) throw new Error('رد Suggestion انجام نشد');
      closeReject();
      setUniversities((prev) => prev.filter((u) => u.id !== rejectOpen!.id));
    } catch {
      setError('رد Suggestion انجام نشد');
    } finally {
      setRejecting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <Card className="p-8 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">{fa.loading}</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-5xl">
        <nav className="mb-6 flex items-center gap-2">
          <Link href="/" className="text-primary hover:underline">
            {fa.home}
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{fa.adminUniversities}</span>
        </nav>
        <h1 className="text-2xl font-bold mb-6">{fa.adminUniversities}</h1>

        {error && (
          <Card className="p-4 border-red-200 bg-red-50">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-sm text-red-900" role="alert">{error}</p>
            </div>
          </Card>
        )}

        {mergeSuccess && (
          <Card className="p-4 border-green-200 bg-green-50">
            <div className="flex items-start gap-3">
              <Check className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
              <p className="text-sm text-green-900" role="status">{mergeSuccess}</p>
            </div>
          </Card>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b bg-muted text-muted-foreground">
                <th className="p-3">{fa.universityList}</th>
                <th className="p-3">{fa.statusActive}</th>
                <th className="p-3">تعداد آگهی</th>
                <th className="p-3">عملیات</th>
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
                    <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium border ${uni.isActive ? 'bg-green-100 text-green-700 border-green-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                      {uni.isActive ? fa.statusActive : fa.statusInactive}
                    </span>
                  </td>
                  <td className="p-3 text-muted-foreground">{uni._count.ads}</td>
                  <td className="p-3">
                    {uni.isActive && universities.length > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => startMerge(uni.id)}
                      >
                        {fa.mergeButton}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {universities.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-muted-foreground">
                    {fa.noUniversities}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {mergeSource && (
          <Card className="mt-8 p-6">
            <h2 className="text-lg font-bold mb-4">{fa.mergeButton}</h2>
            <form onSubmit={submitMerge} className="space-y-4 max-w-md">
              <div>
                <label className="block text-sm font-medium mb-2">{fa.mergeInto}</label>
                <select
                  value={mergeTarget || ''}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="">{fa.mergeTargetPlaceholder}</option>
                  {universities
                    .filter((u) => u.id !== mergeSource && u.isActive)
                    .map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">{fa.mergeReason}</label>
                <textarea
                  value={mergeReason}
onChange={(e) => setMergeReason(e.target.value)}
                  rows={3}
                  className="w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={merging || !mergeTarget || !mergeReason.trim()}>
                  {merging ? fa.loading : fa.mergeButton}
                </Button>
                <Button variant="outline" type="button" onClick={cancelMerge}>
                  {fa.optional}
                </Button>
              </div>
            </form>
          </Card>
        )}

        <Link href="/dashboard" className="mt-8 inline-block text-primary hover:underline">
          {fa.dashboard}
        </Link>
      </div>
    </main>
  );
}
