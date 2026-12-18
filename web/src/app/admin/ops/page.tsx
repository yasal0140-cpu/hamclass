'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/StatusStates';
import { Select } from '@/components/ui/Select';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';

type OutcomeTotal = {
  name: string;
  total: number;
  lastOccurredAt: string | null;
  outcomes: Record<string, number>;
};

type RecentOutcome = {
  name: string;
  outcome: string;
  severity: string;
  value: number | null;
  details: string | null;
  occurredAt: string;
};

type QueueAge = { count: number; oldestAgeHours: number | null };

type OpsResponse = {
  period: { days: number; start: string; end: string; timezone: string };
  totals: OutcomeTotal[];
  recent: RecentOutcome[];
  queues: {
    ads: QueueAge;
    resources: QueueAge;
    reviews: QueueAge;
    supportReports: QueueAge;
  };
  privacy: string;
};

const NAME_LABELS: Record<string, string> = {
  payment_provider_error: 'خطای درگاه پرداخت',
  payment_release_failed: 'خطای آزادسازی پرداخت',
  payment_refund_failed: 'خطای بازپرداخت',
  resource_download_failed: 'خطای دانلود منبع',
  support_ticket_opened: 'گزارش/تیکت جدید',
  support_ticket_resolved: 'حل گزارش/تیکت',
  support_ticket_dismissed: 'رد گزارش/تیکت',
};

const OUTCOME_LABELS: Record<string, string> = {
  failure: 'شکست',
  retryable: 'قابل تلاش دوباره',
  permanent: 'دائمی',
  opened: 'باز شد',
  resolved: 'حل شد',
  dismissed: 'رد شد',
  invalid_token: 'توکن نامعتبر',
  expired: 'منقضی',
  unauthorized: 'غیرمجاز',
  order_not_paid: 'سفارش پرداخت‌نشده',
  revoked: 'لغوشده',
  file_missing: 'فایل موجود نیست',
  checksum_mismatch: 'عدم تطابق چک‌سام',
};

const SEVERITY_LABELS: Record<string, string> = {
  info: 'اطلاع',
  warning: 'هشدار',
  error: 'خطا',
};

const QUEUE_LABELS: Record<keyof OpsResponse['queues'], string> = {
  ads: 'آگهی‌های در صف بازبینی',
  resources: 'منابع در صف بازبینی',
  reviews: 'نظرات در صف بازبینی',
  supportReports: 'گزارش‌های باز',
};

const PERIODS = [
  { value: '7', label: '۷ روز گذشته' },
  { value: '30', label: '۳۰ روز گذشته' },
  { value: '90', label: '۹۰ روز گذشته' },
];

function hours(value: number | null) {
  if (value === null) return '—';
  if (value < 24) return `${value.toLocaleString('fa-IR')} ساعت`;
  return `${Math.floor(value / 24).toLocaleString('fa-IR')} روز`;
}

export default function AdminOpsPage() {
  const [days, setDays] = useState('7');
  const [data, setData] = useState<OpsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (windowDays: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/ops/outcomes?days=${windowDays}`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'خطا در دریافت مشاهدات عملیاتی',
        );
        if (
          response.status === 403 &&
          failure.message === 'خطا در دریافت مشاهدات عملیاتی'
        ) {
          throw new Error('دسترسی به مشاهدات عملیاتی ندارید.');
        }
        throw new Error(failure.message);
      }
      setData((await response.json()) as OpsResponse);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'خطای نامشخص',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days);
  }, [days, load]);

  const totalEvents =
    data?.totals.reduce((sum, item) => sum + item.total, 0) ?? 0;
  const openReports = data?.queues.supportReports.count ?? 0;

  return (
    <main id="main-content">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-bold">مشاهدات عملیاتی</h2>
          <p className="text-sm text-muted-foreground mt-1">
            خطاها و نتیجه‌های عملیاتی جدا از قیف محصول؛ جزئیات پیش از ذخیره
            پاک‌سازی می‌شوند.
          </p>
        </div>
        <Select
          label="بازه گزارش"
          value={days}
          onChange={(event) => setDays(event.target.value)}
          className="w-44"
        >
          {PERIODS.map((period) => (
            <option key={period.value} value={period.value}>
              {period.label}
            </option>
          ))}
        </Select>
      </div>

      {error && <ErrorState title={error} />}
      {loading && !data && <LoadingState title="در حال بارگذاری مشاهدات" />}

      {data && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-sm text-muted-foreground">رویداد عملیاتی</p>
              <p className="mt-1 text-2xl font-bold font-mono">
                {totalEvents.toLocaleString('fa-IR')}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-muted-foreground">گزارش‌های باز</p>
              <p className="mt-1 text-2xl font-bold font-mono">
                {openReports.toLocaleString('fa-IR')}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-muted-foreground">
                قدیمی‌ترین گزارش باز
              </p>
              <p className="mt-1 text-2xl font-bold">
                {hours(data.queues.supportReports.oldestAgeHours)}
              </p>
            </Card>
          </div>

          <Card className="p-5">
            <h3 className="font-semibold mb-3">صف‌های عملیاتی</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline text-right">
                    <th scope="col" className="py-2 font-medium">
                      صف
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      تعداد
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      قدیمی‌ترین مورد
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    Object.keys(QUEUE_LABELS) as Array<
                      keyof OpsResponse['queues']
                    >
                  ).map((key) => (
                    <tr
                      key={key}
                      className="border-b border-hairline last:border-0"
                    >
                      <th scope="row" className="py-2.5 font-normal text-right">
                        {QUEUE_LABELS[key]}
                      </th>
                      <td className="py-2.5 font-mono">
                        {data.queues[key].count.toLocaleString('fa-IR')}
                      </td>
                      <td className="py-2.5">
                        {hours(data.queues[key].oldestAgeHours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="font-semibold mb-3">خلاصه نتیجه‌ها</h3>
            {data.totals.length === 0 ? (
              <EmptyState title="در این بازه رویداد عملیاتی ثبت نشده است" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-hairline text-right">
                      <th scope="col" className="py-2 font-medium">
                        رویداد
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        تعداد
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        نتیجه‌ها
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        آخرین مورد
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.totals.map((item) => (
                      <tr
                        key={item.name}
                        className="border-b border-hairline last:border-0"
                      >
                        <th
                          scope="row"
                          className="py-2.5 font-normal text-right"
                        >
                          {NAME_LABELS[item.name] ?? item.name}
                        </th>
                        <td className="py-2.5 font-mono">
                          {item.total.toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5">
                          {Object.entries(item.outcomes)
                            .map(
                              ([outcome, count]) =>
                                `${OUTCOME_LABELS[outcome] ?? outcome}: ${count.toLocaleString('fa-IR')}`,
                            )
                            .join('، ')}
                        </td>
                        <td className="py-2.5 text-muted-foreground">
                          {item.lastOccurredAt
                            ? new Date(item.lastOccurredAt).toLocaleString(
                                'fa-IR',
                              )
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="font-semibold mb-3">آخرین رویدادها</h3>
            {data.recent.length === 0 ? (
              <EmptyState title="رویدادی برای نمایش نیست" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-hairline text-right">
                      <th scope="col" className="py-2 font-medium">
                        زمان
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        رویداد
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        نتیجه
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        شدت
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        جزئیات پاک‌سازی‌شده
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((item, index) => (
                      <tr
                        key={`${item.occurredAt}-${index}`}
                        className="border-b border-hairline last:border-0 align-top"
                      >
                        <td className="py-2.5 whitespace-nowrap text-muted-foreground">
                          {new Date(item.occurredAt).toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5">
                          {NAME_LABELS[item.name] ?? item.name}
                        </td>
                        <td className="py-2.5">
                          {OUTCOME_LABELS[item.outcome] ?? item.outcome}
                        </td>
                        <td className="py-2.5">
                          {SEVERITY_LABELS[item.severity] ?? item.severity}
                        </td>
                        <td
                          className="py-2.5 text-muted-foreground break-words max-w-xs"
                          dir="auto"
                        >
                          {item.details ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="text-xs text-muted-foreground">{data.privacy}</p>
        </div>
      )}
    </main>
  );
}
