'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';

type OutboxStats = {
  counts: Record<string, number>;
  pending: number;
  dead: number;
  suppressed: number;
  skipped: number;
  oldestDueAt: string | null;
  transport: 'console' | 'smtp';
};

type OutboxMessage = {
  id: string;
  template: string;
  category: string;
  essential: boolean;
  recipient: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  transport: string | null;
  sentAt: string | null;
  createdAt: string;
};

type Suppression = {
  id: string;
  email: string;
  reason: string;
  source: string | null;
  createdAt: string;
};

type TemplateMeta = {
  name: string;
  label: string;
  category: string;
  essential: boolean;
  description: string;
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'در انتظار',
  sending: 'در حال ارسال',
  sent: 'ارسال‌شده',
  failed: 'ناموفق',
  dead: 'معلق (dead)',
  suppressed: 'مسدود',
  skipped: 'لغو‌شده توسط کاربر',
};

const FILTERS = [
  'all',
  'pending',
  'failed',
  'dead',
  'suppressed',
  'skipped',
  'sent',
];

export default function AdminOutboxPage() {
  const [stats, setStats] = useState<OutboxStats | null>(null);
  const [messages, setMessages] = useState<OutboxMessage[]>([]);
  const [suppressions, setSuppressions] = useState<Suppression[]>([]);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    subject: string;
    html: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
      const [outboxResponse, templatesResponse] = await Promise.all([
        fetch(`${apiBase()}/api/v1/admin/outbox${query}`, {
          credentials: 'include',
        }),
        fetch(`${apiBase()}/api/v1/admin/outbox/templates`, {
          credentials: 'include',
        }),
      ]);
      if (!outboxResponse.ok) {
        const failure = await parseApiError(
          outboxResponse,
          'خطا در دریافت صندوق ارسال',
        );
        throw new Error(failure.message);
      }
      const data = (await outboxResponse.json()) as {
        stats: OutboxStats;
        messages: OutboxMessage[];
        suppressions: Suppression[];
      };
      setStats(data.stats);
      setMessages(data.messages);
      setSuppressions(data.suppressions);
      if (templatesResponse.ok) {
        setTemplates((await templatesResponse.json()) as TemplateMeta[]);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'خطای نامشخص',
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (path: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${apiBase()}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) {
        const failure = await parseApiError(response, 'خطا در انجام عملیات');
        throw new Error(failure.message);
      }
      setNotice('عملیات انجام شد.');
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'خطای نامشخص',
      );
    } finally {
      setBusy(false);
    }
  };

  const showPreview = async (template: string) => {
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/outbox/templates/${encodeURIComponent(template)}/preview`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'پیش‌نمایش در دسترس نیست',
        );
        throw new Error(failure.message);
      }
      const data = (await response.json()) as { subject: string; html: string };
      setPreview({ subject: data.subject, html: data.html });
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'خطای نامشخص',
      );
    }
  };

  if (loading && !stats) {
    return (
      <main id="main-content">
        <LoadingState title="در حال بارگذاری صندوق ارسال" />
      </main>
    );
  }

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-2">ایمیل تراکنشی و صندوق ارسال</h2>
      <p className="text-sm text-muted-foreground mb-4">
        ارسال‌ها از الگوی outbox با تلاش مجدد نمایی، dead-letter و مسدودسازی
        bounce/complaint استفاده می‌کنند. محتوای ایمیل و توکن‌ها در این صفحه
        نمایش داده نمی‌شود.
      </p>

      {error && (
        <p className="text-sm text-coral-dark mb-3" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-green-700 mb-3" role="status">
          {notice}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
        {[
          ['در انتظار/تلاش مجدد', stats?.pending ?? 0],
          ['معلق (dead)', stats?.dead ?? 0],
          ['مسدود', stats?.suppressed ?? 0],
          ['لغو‌شده توسط کاربر', stats?.skipped ?? 0],
          ['ارسال‌شده', stats?.counts.sent ?? 0],
        ].map(([label, value]) => (
          <Card key={String(label)} className="p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {FILTERS.map((status) => (
          <Button
            key={status}
            size="sm"
            variant={filter === status ? 'primary' : 'outline'}
            onClick={() => setFilter(status)}
          >
            {status === 'all' ? 'همه' : STATUS_LABELS[status] ?? status}
          </Button>
        ))}
        <Button
          size="sm"
          variant="gold"
          isLoading={busy}
          onClick={() => void act('/api/v1/admin/outbox/process')}
        >
          پردازش فوری صف
        </Button>
      </div>

      <Card className="p-5 mb-4 overflow-x-auto">
        <h3 className="font-semibold mb-3">پیام‌ها</h3>
        {messages.length === 0 ? (
          <EmptyState title="پیامی در این وضعیت وجود ندارد" />
        ) : (
          <table className="w-full text-sm">
            <caption className="sr-only">پیام‌های صندوق ارسال</caption>
            <thead className="bg-neutral-chip">
              <tr>
                <th scope="col" className="p-2 text-right">الگو</th>
                <th scope="col" className="p-2 text-right">گیرنده</th>
                <th scope="col" className="p-2 text-right">وضعیت</th>
                <th scope="col" className="p-2 text-right">تلاش</th>
                <th scope="col" className="p-2 text-right">زمان</th>
                <th scope="col" className="p-2 text-right">آخرین خطا</th>
                <th scope="col" className="p-2 text-right">اقدام</th>
              </tr>
            </thead>
            <tbody>
              {messages.map((message) => (
                <tr key={message.id} className="border-t border-hairline">
                  <td className="p-2">
                    <span className="font-mono text-xs">{message.template}</span>
                    <div className="text-xs text-muted-foreground">
                      {message.essential ? 'ضروری' : 'اختیاری'}
                    </div>
                  </td>
                  <td className="p-2 font-mono text-xs">{message.recipient}</td>
                  <td className="p-2">
                    <StatusBadge status={message.status} size="sm" />
                  </td>
                  <td className="p-2">
                    {message.attempts}/{message.maxAttempts}
                  </td>
                  <td className="p-2 text-xs">
                    {new Date(message.createdAt).toLocaleString('fa-IR')}
                  </td>
                  <td className="p-2 text-xs max-w-[18rem] break-words">
                    {message.lastError ?? '—'}
                  </td>
                  <td className="p-2">
                    {['failed', 'dead', 'suppressed', 'skipped'].includes(
                      message.status,
                    ) && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={busy}
                        onClick={() =>
                          void act(
                            `/api/v1/admin/outbox/${message.id}/retry`,
                          )
                        }
                      >
                        تلاش دوباره
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold mb-3">مسدودسازی‌ها</h3>
          {suppressions.length === 0 ? (
            <EmptyState title="نشانی مسدودی ثبت نشده است" />
          ) : (
            <ul className="space-y-2 text-sm">
              {suppressions.map((item) => (
                <li
                  key={item.id}
                  className="rounded-card border border-hairline p-3"
                >
                  <p className="font-mono text-xs">{item.email}</p>
                  <p className="text-xs text-muted-foreground">
                    دلیل: {item.reason} — منبع: {item.source ?? '—'} —{' '}
                    {new Date(item.createdAt).toLocaleString('fa-IR')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold mb-3">پیش‌نمایش الگوها</h3>
          <div className="flex flex-wrap gap-2 mb-3">
            {templates.map((template) => (
              <Button
                key={template.name}
                size="sm"
                variant="outline"
                onClick={() => void showPreview(template.name)}
              >
                {template.label}
              </Button>
            ))}
          </div>
          {preview ? (
            <div>
              <p className="text-sm font-medium mb-2">{preview.subject}</p>
              <iframe
                title="پیش‌نمایش ایمیل"
                sandbox=""
                srcDoc={preview.html}
                className="w-full h-72 rounded-card border border-hairline bg-white"
              />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              یک الگو را برای پیش‌نمایش انتخاب کنید. ارسال واقعی انجام نمی‌شود.
            </p>
          )}
        </Card>
      </div>
    </main>
  );
}
