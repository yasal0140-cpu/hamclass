'use client';
import { apiBase } from '../../../lib/api-url';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, X, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type University = {
  id: string;
  name: string;
  isActive: boolean;
  aliases: { id: string; name: string }[];
  _count: { ads: number };
};

type UniversitySuggestion = {
  id: string;
  name: string;
  city: string | null;
  reason: string | null;
  status: string;
  submittedBy?: { username: string } | null;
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
  const [rejectOpen, setRejectOpen] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [aliasUniversity, setAliasUniversity] = useState<University | null>(
    null,
  );
  const [aliasList, setAliasList] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [aliasName, setAliasName] = useState('');
  const [aliasBusy, setAliasBusy] = useState(false);
  const [aliasLoading, setAliasLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<UniversitySuggestion[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = apiBase();
    const controller = new AbortController();
    Promise.all([
      fetch(`${apiUrl}/api/v1/universities`, {
        credentials: 'include',
        signal: controller.signal,
      }),
      fetch(`${apiUrl}/api/v1/universities/suggestions`, {
        credentials: 'include',
        signal: controller.signal,
      }),
    ])
      .then(async ([unisResponse, suggestionsResponse]) => {
        if (unisResponse.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!unisResponse.ok) {
          const failure = await parseApiError(unisResponse, fa.loadingError);
          throw new Error(failure.message);
        }
        setUniversities((await unisResponse.json()) as University[]);
        if (suggestionsResponse.ok) {
          setSuggestions(
            (await suggestionsResponse.json()) as UniversitySuggestion[],
          );
        }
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
      const apiUrl = apiBase();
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
      if (!response.ok) {
        const failure = await parseApiError(response, fa.mergeFailed);
        throw new Error(failure.message);
      }
      setMergeSuccess(fa.mergeSuccess);
      setMergeSource(null);
      setMergeTarget('');
      setMergeReason('');
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.mergeFailed,
      );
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
      const apiUrl = apiBase();
      const response = await fetch(
        `${apiUrl}/api/v1/universities/suggestions/${encodeURIComponent(rejectOpen.id)}/reject`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'رد پیشنهاد دانشگاه انجام نشد.',
        );
        throw new Error(failure.message);
      }
      const rejectedId = rejectOpen.id;
      closeReject();
      setSuggestions((prev) => prev.filter((item) => item.id !== rejectedId));
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'رد پیشنهاد دانشگاه انجام نشد.',
      );
    } finally {
      setRejecting(false);
    }
  };

  const approveSuggestion = async (suggestion: UniversitySuggestion) => {
    setApprovingId(suggestion.id);
    setError(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(
        `${apiUrl}/api/v1/universities/suggestions/${encodeURIComponent(suggestion.id)}/approve`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'تأیید پیشنهاد دانشگاه انجام نشد.',
        );
        throw new Error(failure.message);
      }
      setSuggestions((prev) =>
        prev.filter((item) => item.id !== suggestion.id),
      );
      const refreshed = await fetch(`${apiUrl}/api/v1/universities`, {
        credentials: 'include',
      });
      if (refreshed.ok) {
        setUniversities((await refreshed.json()) as University[]);
      }
      setMergeSuccess(`دانشگاه «${suggestion.name}» تأیید و اضافه شد.`);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'تأیید پیشنهاد دانشگاه انجام نشد.',
      );
    } finally {
      setApprovingId(null);
    }
  };

  const openAliases = async (university: University) => {
    setAliasUniversity(university);
    setAliasName('');
    setAliasLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/universities/${encodeURIComponent(university.id)}`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const data = (await response.json()) as {
        aliases?: { id: string; name: string }[];
      };
      setAliasList(data.aliases ?? []);
    } catch {
      setAliasList(university.aliases ?? []);
    } finally {
      setAliasLoading(false);
    }
  };

  const addAlias = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!aliasUniversity || !aliasName.trim()) return;
    setAliasBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/universities/${encodeURIComponent(aliasUniversity.id)}/aliases`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: aliasName.trim() }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'افزودن نام جایگزین انجام نشد.',
        );
        throw new Error(failure.message);
      }
      const created = (await response.json()) as { id: string; name: string };
      setAliasList((current) => [...current, created]);
      setAliasName('');
      setMergeSuccess('نام جایگزین ثبت شد.');
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'افزودن نام جایگزین انجام نشد.',
      );
    } finally {
      setAliasBusy(false);
    }
  };

  const removeAlias = async (aliasId: string) => {
    setAliasBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/universities/aliases/${encodeURIComponent(aliasId)}`,
        { method: 'DELETE', credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'حذف نام جایگزین انجام نشد.',
        );
        throw new Error(failure.message);
      }
      setAliasList((current) =>
        current.filter((alias) => alias.id !== aliasId),
      );
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'حذف نام جایگزین انجام نشد.',
      );
    } finally {
      setAliasBusy(false);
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
              <p className="text-sm text-red-900" role="alert">
                {error}
              </p>
            </div>
          </Card>
        )}

        {mergeSuccess && (
          <Card className="p-4 border-green-200 bg-green-50">
            <div className="flex items-start gap-3">
              <Check className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
              <p className="text-sm text-green-900" role="status">
                {mergeSuccess}
              </p>
            </div>
          </Card>
        )}

        {suggestions.length > 0 && (
          <Card className="p-5 mb-6">
            <h2 className="text-lg font-bold mb-4">پیشنهادهای دانشگاه</h2>
            <ul className="space-y-3">
              {suggestions.map((suggestion) => (
                <li
                  key={suggestion.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-hairline p-3"
                >
                  <div>
                    <p className="font-medium">{suggestion.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[suggestion.city, suggestion.submittedBy?.username]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {suggestion.reason && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {suggestion.reason}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => void approveSuggestion(suggestion)}
                      isLoading={approvingId === suggestion.id}
                      disabled={approvingId !== null}
                    >
                      تأیید
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openReject(suggestion.id, suggestion.name)}
                      disabled={approvingId !== null}
                    >
                      رد
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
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
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-xs font-medium border ${uni.isActive ? 'bg-green-100 text-green-700 border-green-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}
                    >
                      {uni.isActive ? fa.statusActive : fa.statusInactive}
                    </span>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {uni._count.ads}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openAliases(uni)}
                      >
                        نام‌های جایگزین
                      </Button>
                      {uni.isActive && universities.length > 1 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startMerge(uni.id)}
                        >
                          {fa.mergeButton}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {universities.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 text-center text-muted-foreground"
                  >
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
                <label className="block text-sm font-medium mb-2">
                  {fa.mergeInto}
                </label>
                <select
                  value={mergeTarget || ''}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
                  className="w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={merging || !mergeTarget || !mergeReason.trim()}
                >
                  {merging ? fa.loading : fa.mergeButton}
                </Button>
                <Button variant="outline" type="button" onClick={cancelMerge}>
                  {fa.optional}
                </Button>
              </div>
            </form>
          </Card>
        )}

        <Link
          href="/dashboard"
          className="mt-8 inline-block text-primary hover:underline"
        >
          {fa.dashboard}
        </Link>
      </div>

      <Modal
        open={rejectOpen !== null}
        onClose={closeReject}
        title={`رد پیشنهاد دانشگاه ${rejectOpen?.name ?? ''}`}
      >
        <form onSubmit={submitReject} className="space-y-3">
          <Input
            label="دلیل رد"
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            required
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              isLoading={rejecting}
              disabled={!rejectReason.trim()}
            >
              ثبت رد
            </Button>
            <Button type="button" variant="outline" onClick={closeReject}>
              انصراف
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={aliasUniversity !== null}
        onClose={() => setAliasUniversity(null)}
        title={`نام‌های جایگزین ${aliasUniversity?.name ?? ''}`}
      >
        {aliasLoading ? (
          <p className="text-sm text-muted-foreground">{fa.loading}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {aliasList.length === 0 && (
              <li className="text-muted-foreground">
                نام جایگزینی ثبت نشده است.
              </li>
            )}
            {aliasList.map((alias) => (
              <li
                key={alias.id}
                className="flex items-center justify-between gap-2 rounded-card border border-hairline p-2"
              >
                <span>{alias.name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void removeAlias(alias.id)}
                  disabled={aliasBusy}
                >
                  حذف
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addAlias} className="space-y-3">
          <Input
            label="نام جایگزین جدید"
            value={aliasName}
            onChange={(event) => setAliasName(event.target.value)}
          />
          <Button
            type="submit"
            isLoading={aliasBusy}
            disabled={!aliasName.trim()}
          >
            افزودن نام جایگزین
          </Button>
        </form>
      </Modal>
    </main>
  );
}
