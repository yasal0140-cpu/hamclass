'use client';
import { apiBase } from '../../lib/api-url';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { parseApiError } from '../../lib/api-error';
import fa from '../../locales/fa';

const targetTypeLabels: Record<string, string> = {
  ad: fa.reportTargetAd,
  review: fa.reportTargetReview,
  user: fa.reportTargetUser,
  resource: fa.reportTargetResource,
};

const categoryLabels: Record<string, string> = {
  safety: fa.reportCategorySafety,
  copyright: fa.reportCategoryCopyright,
  fraud: fa.reportCategoryFraud,
  spam: fa.reportCategorySpam,
  other: fa.reportCategoryOther,
};

export default function ReportPage() {
  const searchParams = useSearchParams();
  const [targetType, setTargetType] = useState(
    searchParams.get('targetType') || 'ad',
  );
  const [targetId, setTargetId] = useState(searchParams.get('targetId') || '');
  const [category, setCategory] = useState('other');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setTargetType(searchParams.get('targetType') || 'ad');
    setTargetId(searchParams.get('targetId') || '');
  }, [searchParams]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    setFieldErrors({});
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          targetType,
          targetId,
          category,
          explanation: explanation || undefined,
        }),
      });
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent(
            `/report?targetType=${targetType}&targetId=${targetId}`,
          )}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.reportFailed);
        setFieldErrors(failure.fieldErrors);
        setErrorMessage(failure.message);
        return;
      }
      setSuccessMessage(fa.reportSubmitted);
      setExplanation('');
    } catch {
      setErrorMessage(fa.reportFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <section className="mx-auto max-w-lg space-y-4">
        <h1 className="text-2xl font-bold">{fa.reportTitle}</h1>
        {successMessage && (
          <p role="status" className="rounded border p-3 text-green-700">
            {successMessage}
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="rounded border p-3 text-red-700">
            {errorMessage}
          </p>
        )}
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="targetType" className="mb-1 block font-medium">
              {fa.reportTargetType}
            </label>
            <select
              id="targetType"
              value={targetType}
              onChange={(event) => setTargetType(event.target.value)}
              className="w-full rounded border p-2"
            >
              {Object.entries(targetTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {fieldErrors.targetType && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {fieldErrors.targetType}
              </p>
            )}
          </div>
          <div>
            <Input
              id="targetId"
              label="شناسه مورد گزارش‌شده"
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
              error={fieldErrors.targetId}
              required
            />
          </div>
          <div>
            <label htmlFor="category" className="mb-1 block font-medium">
              {fa.reportCategory}
            </label>
            <select
              id="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full rounded border p-2"
            >
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {fieldErrors.category && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {fieldErrors.category}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="explanation" className="mb-1 block font-medium">
              {fa.reportExplanation}
            </label>
            <textarea
              id="explanation"
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              rows={4}
              maxLength={2000}
              className="w-full rounded border p-2"
            />
            {fieldErrors.explanation && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {fieldErrors.explanation}
              </p>
            )}
          </div>
          <Button type="submit" disabled={submitting}>
            {submitting ? '...' : fa.reportSubmit}
          </Button>
        </form>
      </section>
    </main>
  );
}
