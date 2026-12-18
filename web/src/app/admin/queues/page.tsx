'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type Tab = 'ads' | 'resources' | 'reviews' | 'reports';

type Ad = {
  id: string;
  courseTitle: string;
  status: string;
  pricePerHour: number;
  moderationReason: string | null;
  user: { username: string; name: string | null };
};

type ResourceItem = {
  id: string;
  title: string;
  course: string;
  status: string;
  moderationReason: string | null;
  seller: { username: string; name: string | null };
};

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  status: string;
  moderationReason: string | null;
  tutor: { username: string; name: string | null };
  ad: { courseTitle: string } | null;
};

type ReportItem = {
  id: string;
  targetType: string;
  targetId: string;
  category: string;
  severity: string;
  explanation: string | null;
  status: string;
  createdAt: string;
  reporter: { username: string };
};

const TABS: { id: Tab; label: string }[] = [
  { id: 'ads', label: 'آگهی‌ها' },
  { id: 'resources', label: 'منابع' },
  { id: 'reviews', label: 'نظرات' },
  { id: 'reports', label: 'گزارش‌ها' },
];

export default function AdminQueuesPage() {
  const [tab, setTab] = useState<Tab>('ads');
  const [ads, setAds] = useState<Ad[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<
    | { kind: 'ad'; id: string; label: string; action: 'disable' | 'restore' }
    | {
        kind: 'resource';
        id: string;
        label: string;
        action: 'hide' | 'reject' | 'restore';
      }
    | {
        kind: 'review';
        id: string;
        label: string;
        action: 'hide' | 'remove' | 'restore';
      }
    | {
        kind: 'report';
        id: string;
        label: string;
        action: 'resolve' | 'dismiss';
      }
    | null
  >(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const requests: Record<Tab, string> = {
        ads: '/api/v1/admin/queues/ads',
        resources: '/api/v1/admin/queues/resources',
        reviews: '/api/v1/admin/queues/reviews',
        reports: '/api/v1/admin/reports',
      };
      const response = await fetch(`${apiBase()}${requests[tab]}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const data = await response.json();
      if (tab === 'ads') setAds(data as Ad[]);
      if (tab === 'resources') setResources(data as ResourceItem[]);
      if (tab === 'reviews') setReviews(data as Review[]);
      if (tab === 'reports') setReports(data as ReportItem[]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!action) return;
    if (action.kind !== 'ad' && !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      let path = '';
      let body: Record<string, unknown> = {};
      if (action.kind === 'ad') {
        path =
          action.action === 'restore'
            ? `/api/v1/ads/${encodeURIComponent(action.id)}/restore`
            : `/api/v1/admin/ads/${encodeURIComponent(action.id)}/disable`;
      } else if (action.kind === 'resource') {
        path = `/api/v1/resources/listings/${encodeURIComponent(action.id)}/${action.action}`;
        body = { reason: reason.trim() };
      } else if (action.kind === 'review') {
        path = `/api/v1/admin/reviews/${encodeURIComponent(action.id)}/${action.action}`;
        body = { reason: reason.trim() };
      } else {
        path = `/api/v1/admin/reports/${encodeURIComponent(action.id)}/${action.action}`;
        body = { resolutionNote: reason.trim() };
      }
      const response = await fetch(`${apiBase()}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setNotice('اقدام بازبینی ثبت شد.');
      setAction(null);
      setReason('');
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setBusy(false);
    }
  };

  const open = (next: NonNullable<typeof action>, needsReason = true) => {
    setAction(next);
    setReason(needsReason ? '' : '—');
  };

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-4">صف‌های بازبینی</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-card border px-3 py-1.5 text-sm ${
              tab === item.id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-hairline hover:bg-accent'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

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

      {loading ? (
        <LoadingState title={fa.loading} />
      ) : (
        <Card className="p-0 overflow-x-auto">
          {tab === 'ads' &&
            (ads.length === 0 ? (
              <div className="p-8">
                <EmptyState title="آگهی در صف نیست" />
              </div>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">صف بازبینی آگهی‌ها</caption>
                <thead className="bg-neutral-chip">
                  <tr>
                    <th scope="col" className="p-3 text-right">
                      عنوان
                    </th>
                    <th scope="col" className="p-3 text-right">
                      مدرس
                    </th>
                    <th scope="col" className="p-3 text-right">
                      وضعیت
                    </th>
                    <th scope="col" className="p-3 text-right">
                      عملیات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ads.map((ad) => (
                    <tr key={ad.id}>
                      <td className="p-3">{ad.courseTitle}</td>
                      <td className="p-3">{ad.user.username}</td>
                      <td className="p-3">
                        <StatusBadge status={ad.status} />
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="gold"
                            onClick={() =>
                              open(
                                {
                                  kind: 'ad',
                                  id: ad.id,
                                  label: ad.courseTitle,
                                  action: 'disable',
                                },
                                false,
                              )
                            }
                          >
                            غیرفعال‌سازی
                          </Button>
                          {(ad.status === 'hidden' ||
                            ad.status === 'rejected') && (
                            <Button
                              size="sm"
                              onClick={() =>
                                open(
                                  {
                                    kind: 'ad',
                                    id: ad.id,
                                    label: ad.courseTitle,
                                    action: 'restore',
                                  },
                                  false,
                                )
                              }
                            >
                              بازگردانی
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}

          {tab === 'resources' &&
            (resources.length === 0 ? (
              <div className="p-8">
                <EmptyState title="منبعی در صف نیست" />
              </div>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">صف بازبینی منابع</caption>
                <thead className="bg-neutral-chip">
                  <tr>
                    <th scope="col" className="p-3 text-right">
                      عنوان
                    </th>
                    <th scope="col" className="p-3 text-right">
                      فروشنده
                    </th>
                    <th scope="col" className="p-3 text-right">
                      وضعیت
                    </th>
                    <th scope="col" className="p-3 text-right">
                      عملیات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {resources.map((resource) => (
                    <tr key={resource.id}>
                      <td className="p-3">{resource.title}</td>
                      <td className="p-3">{resource.seller.username}</td>
                      <td className="p-3">
                        <StatusBadge status={resource.status} />
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              open({
                                kind: 'resource',
                                id: resource.id,
                                label: resource.title,
                                action: 'hide',
                              })
                            }
                          >
                            پنهان
                          </Button>
                          <Button
                            size="sm"
                            variant="gold"
                            onClick={() =>
                              open({
                                kind: 'resource',
                                id: resource.id,
                                label: resource.title,
                                action: 'reject',
                              })
                            }
                          >
                            رد
                          </Button>
                          <Button
                            size="sm"
                            onClick={() =>
                              open(
                                {
                                  kind: 'resource',
                                  id: resource.id,
                                  label: resource.title,
                                  action: 'restore',
                                },
                                false,
                              )
                            }
                          >
                            بازگردانی
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}

          {tab === 'reviews' &&
            (reviews.length === 0 ? (
              <div className="p-8">
                <EmptyState title="نظری در صف نیست" />
              </div>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">صف بازبینی نظرات</caption>
                <thead className="bg-neutral-chip">
                  <tr>
                    <th scope="col" className="p-3 text-right">
                      مدرس
                    </th>
                    <th scope="col" className="p-3 text-right">
                      امتیاز
                    </th>
                    <th scope="col" className="p-3 text-right">
                      متن
                    </th>
                    <th scope="col" className="p-3 text-right">
                      عملیات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((review) => (
                    <tr key={review.id}>
                      <td className="p-3">{review.tutor.username}</td>
                      <td className="p-3">{review.rating}</td>
                      <td className="p-3 max-w-xs">{review.comment ?? '—'}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              open({
                                kind: 'review',
                                id: review.id,
                                label: `review ${review.id}`,
                                action: 'hide',
                              })
                            }
                          >
                            پنهان
                          </Button>
                          <Button
                            size="sm"
                            variant="gold"
                            onClick={() =>
                              open({
                                kind: 'review',
                                id: review.id,
                                label: `review ${review.id}`,
                                action: 'remove',
                              })
                            }
                          >
                            حذف
                          </Button>
                          <Button
                            size="sm"
                            onClick={() =>
                              open(
                                {
                                  kind: 'review',
                                  id: review.id,
                                  label: `review ${review.id}`,
                                  action: 'restore',
                                },
                                false,
                              )
                            }
                          >
                            بازگردانی
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}

          {tab === 'reports' &&
            (reports.length === 0 ? (
              <div className="p-8">
                <EmptyState title="گزارشی در صف نیست" />
              </div>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">صف گزارش‌های کاربران</caption>
                <thead className="bg-neutral-chip">
                  <tr>
                    <th scope="col" className="p-3 text-right">
                      هدف
                    </th>
                    <th scope="col" className="p-3 text-right">
                      دسته
                    </th>
                    <th scope="col" className="p-3 text-right">
                      شدت
                    </th>
                    <th scope="col" className="p-3 text-right">
                      وضعیت
                    </th>
                    <th scope="col" className="p-3 text-right">
                      عملیات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report.id}>
                      <td className="p-3">
                        {report.targetType} —{' '}
                        <span className="font-mono text-xs">
                          {report.targetId}
                        </span>
                      </td>
                      <td className="p-3">{report.category}</td>
                      <td className="p-3">{report.severity}</td>
                      <td className="p-3">
                        <StatusBadge status={report.status} />
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            onClick={() =>
                              open({
                                kind: 'report',
                                id: report.id,
                                label: `${report.targetType} ${report.targetId}`,
                                action: 'resolve',
                              })
                            }
                          >
                            حل شد
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              open({
                                kind: 'report',
                                id: report.id,
                                label: `${report.targetType} ${report.targetId}`,
                                action: 'dismiss',
                              })
                            }
                          >
                            رد گزارش
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
        </Card>
      )}

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title="تأیید اقدام بازبینی"
      >
        <p className="text-sm">
          هدف: <strong>{action?.label}</strong>
        </p>
        {action?.kind !== 'ad' && (
          <Input
            label="دلیل / یادداشت بازبینی"
            value={reason === '—' ? '' : reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        )}
        <div className="flex gap-2">
          <Button
            variant="gold"
            onClick={() => void submit()}
            isLoading={busy}
            disabled={action?.kind !== 'ad' && !reason.trim()}
          >
            تأیید
          </Button>
          <Button variant="outline" onClick={() => setAction(null)}>
            انصراف
          </Button>
        </div>
      </Modal>
    </main>
  );
}
