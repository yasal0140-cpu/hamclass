'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '@/components/StatusStates';
import { Select } from '@/components/ui/Select';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';

type FunnelStage = {
  name: string;
  count: number;
  shareOfFirst: number | null;
};

type FunnelResponse = {
  period: { days: number; start: string; end: string; timezone: string };
  stages: FunnelStage[];
  totalEvents: number;
  privacy: string;
};

const STAGE_LABELS: Record<string, string> = {
  signup_started: 'شروع ثبت‌نام',
  email_verified: 'تأیید ایمیل',
  profile_completed: 'تکمیل پروفایل',
  ad_published: 'انتشار آگهی',
  search_submitted: 'جست‌وجو',
  search_results_viewed: 'مشاهده نتایج جست‌وجو',
  ad_viewed: 'بازدید آگهی',
  booking_requested: 'درخواست کلاس',
  booking_accepted: 'پذیرش درخواست',
  payment_verified: 'پرداخت تأییدشده',
  booking_released: 'آزادسازی پرداخت',
  review_submitted: 'ثبت نظر',
  resource_listing_published: 'انتشار منبع',
  resource_payment_verified: 'پرداخت منبع',
  resource_delivered: 'تحویل منبع',
};

const PERIODS = [
  { value: '7', label: '۷ روز گذشته' },
  { value: '30', label: '۳۰ روز گذشته' },
  { value: '90', label: '۹۰ روز گذشته' },
];

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState('30');
  const [data, setData] = useState<FunnelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (windowDays: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/analytics/funnel?days=${windowDays}`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, 'خطا در دریافت تحلیل قیف');
        if (response.status === 403 && failure.message === 'خطا در دریافت تحلیل قیف') {
          throw new Error('دسترسی به تحلیل قیف ندارید.');
        }
        throw new Error(failure.message);
      }
      setData((await response.json()) as FunnelResponse);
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

  const firstCount = data?.stages[0]?.count ?? 0;

  return (
    <main id="main-content">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-bold">قیف رویدادهای محصول</h2>
          <p className="text-sm text-muted-foreground mt-1">
            شمارش سمت سرور از رویدادهای تأییدشده؛ بدون شناسه کاربر، IP، متن
            جست‌وجو یا داده پرداخت.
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
      {loading && !data && <LoadingState title="در حال بارگذاری قیف" />}

      {data && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-sm text-muted-foreground">
            <span>
              {data.totalEvents.toLocaleString('fa-IR')} رویداد در{' '}
              {data.period.days.toLocaleString('fa-IR')} روز گذشته
            </span>
            <span dir="ltr" className="font-mono text-xs">
              {new Date(data.period.start).toLocaleDateString('fa-IR')} —{' '}
              {new Date(data.period.end).toLocaleDateString('fa-IR')}
            </span>
          </div>

          {data.stages.every((stage) => stage.count === 0) ? (
            <EmptyState title="هنوز رویدادی ثبت نشده است" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  شمارش مراحل قیف و سهم هر مرحله از شروع ثبت‌نام
                </caption>
                <thead>
                  <tr className="border-b border-hairline text-right">
                    <th scope="col" className="py-2 font-medium">
                      مرحله
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      شمارش
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      سهم از شروع ثبت‌نام
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      نمودار
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.stages.map((stage) => {
                    const share =
                      stage.shareOfFirst === null
                        ? '—'
                        : `٪${Math.round(stage.shareOfFirst * 100).toLocaleString(
                            'fa-IR',
                          )}`;
                    const width =
                      firstCount > 0
                        ? Math.min(
                            100,
                            Math.round((stage.count / firstCount) * 100),
                          )
                        : 0;
                    return (
                      <tr
                        key={stage.name}
                        className="border-b border-hairline last:border-0"
                      >
                        <th scope="row" className="py-2.5 font-normal text-right">
                          {STAGE_LABELS[stage.name] ?? stage.name}
                        </th>
                        <td className="py-2.5 font-mono">
                          {stage.count.toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5 font-mono">{share}</td>
                        <td className="py-2.5 w-40">
                          <span
                            className="block h-2 rounded-full bg-primary"
                            style={{ width: `${width}%` }}
                            aria-hidden="true"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-4 text-xs text-muted-foreground">{data.privacy}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            مراحل مستقل‌اند؛ سهم بیشتر از ۱۰۰٪ یعنی رویدادهایی از کاربران دوره‌های
            قبل هم در این بازه ثبت شده‌اند.
          </p>
        </Card>
      )}
    </main>
  );
}
