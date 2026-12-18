'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type AuditEvent = {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: string | null;
  createdAt: string;
  user: { username: string; name: string | null };
};

export default function AdminAuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [action, setAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = action.trim()
        ? `?limit=200&action=${encodeURIComponent(action.trim())}`
        : '?limit=200';
      const response = await fetch(`${apiBase()}/api/v1/admin/audit${query}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setEvents((await response.json()) as AuditEvent[]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, [action]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-2">رویدادهای حسابرسی</h2>
      <p className="text-sm text-muted-foreground mb-4">
        این رویدادها فقط‌افزودنی هستند؛ پایگاه داده ویرایش یا حذف آن‌ها را رد
        می‌کند. رمز عبور، توکن و محتوای فایل هرگز ثبت نمی‌شود.
      </p>

      <Card className="p-4 mb-4">
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void load();
          }}
        >
          <div className="flex-1">
            <Input
              label="فیلتر دقیق action"
              value={action}
              onChange={(event) => setAction(event.target.value)}
              placeholder="مثلاً finance.refund"
            />
          </div>
          <Button type="submit" isLoading={loading}>
            اعمال فیلتر
          </Button>
        </form>
      </Card>

      {error && <p className="text-sm text-coral-dark mb-3" role="alert">{error}</p>}
      {loading ? (
        <LoadingState title={fa.loading} />
      ) : events.length === 0 ? (
        <Card className="p-8"><EmptyState title="رویدادی نیست" /></Card>
      ) : (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">رویدادهای حسابرسی مدیریت</caption>
            <thead className="bg-neutral-chip">
              <tr>
                <th scope="col" className="p-2 text-right">زمان</th>
                <th scope="col" className="p-2 text-right">کاربر</th>
                <th scope="col" className="p-2 text-right">رویداد</th>
                <th scope="col" className="p-2 text-right">هدف</th>
                <th scope="col" className="p-2 text-right">جزئیات</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td className="p-2">
                    {new Date(event.createdAt).toLocaleString('fa-IR')}
                  </td>
                  <td className="p-2">{event.user.username}</td>
                  <td className="p-2 font-mono text-xs">{event.action}</td>
                  <td className="p-2">
                    {event.targetType ?? '—'}
                    {event.targetId ? (
                      <div className="font-mono text-xs text-muted-foreground">
                        {event.targetId}
                      </div>
                    ) : null}
                  </td>
                  <td className="p-2 max-w-md break-words text-xs">
                    {event.details ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </main>
  );
}
