'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { useReauth } from '@/components/admin/Reauth';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type Tab =
  | 'summary'
  | 'transactions'
  | 'ledger'
  | 'reconciliation'
  | 'disputes'
  | 'refunds'
  | 'payouts'
  | 'manual-card';

const TABS: { id: Tab; label: string }[] = [
  { id: 'summary', label: 'موجودی و خلاصه' },
  { id: 'transactions', label: 'تراکنش‌ها' },
  { id: 'ledger', label: 'دفتر کل' },
  { id: 'reconciliation', label: 'مغایرت‌گیری' },
  { id: 'disputes', label: 'اختلاف‌ها' },
  { id: 'refunds', label: 'بازپرداخت‌ها' },
  { id: 'payouts', label: 'تسویه‌ها' },
  { id: 'manual-card', label: 'کارت به کارت' },
];

export default function AdminFinancePage() {
  const { fetchWithReauth, dialog } = useReauth();
  const [tab, setTab] = useState<Tab>('summary');
  const [dataTab, setDataTab] = useState<Tab | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const pathFor = useCallback(
    (selected: Tab) => {
      switch (selected) {
        case 'summary':
          return '/api/v1/admin/finance/summary';
        case 'transactions':
          return '/api/v1/admin/finance/transactions?limit=50';
        case 'ledger':
          return '/api/v1/admin/finance/ledger?limit=50';
        case 'reconciliation':
          return `/api/v1/admin/finance/reconciliation?date=${encodeURIComponent(date)}`;
        case 'disputes':
          return '/api/v1/admin/finance/disputes';
        case 'refunds':
          return '/api/v1/admin/finance/refunds';
        case 'payouts':
          return '/api/v1/admin/finance/payouts';
        case 'manual-card':
          return '/api/v1/admin/finance/manual-card';
      }
    },
    [date],
  );

  const load = useCallback(async () => {
    const requestedTab = tab;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBase()}${pathFor(tab)}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setData(await response.json());
      setDataTab(requestedTab);
    } catch (requestError) {
      setData(null);
      setDataTab(null);
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, [pathFor, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const reviewManualCard = async (
    paymentId: string,
    action: 'confirm' | 'reject',
  ) => {
    const question =
      action === 'confirm'
        ? fa.manualCardConfirmQuestion
        : fa.manualCardRejectQuestion;
    if (!window.confirm(question)) return;
    setActionError(null);
    setActionMessage(null);
    setActingId(paymentId);
    try {
      const response = await fetchWithReauth(
        `${apiBase()}/api/v1/admin/finance/manual-card/${encodeURIComponent(paymentId)}/${action}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        setActionError(failure.message);
        return;
      }
      setActionMessage(
        action === 'confirm' ? fa.manualCardConfirmed : fa.manualCardRejected,
      );
      await load();
    } catch (requestError) {
      setActionError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setActingId(null);
    }
  };

  const exportCsv = async (type: string) => {
    setError(null);
    try {
      const response = await fetchWithReauth(
        `${apiBase()}/api/v1/admin/exports/${encodeURIComponent(type)}`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const payload = (await response.json()) as {
        filename: string;
        csv: string;
        rowCount: number;
      };
      const blob = new Blob([payload.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = payload.filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-2">مالی و تسویه</h2>
      <p className="text-sm text-muted-foreground mb-4">
        خروجی‌ها حداکثر ۱۰۰۰ ردیف دارند، فقط برای نقش‌های مجاز هستند و هر
        خروجی در رویدادهای حسابرسی ثبت می‌شود. داده‌های شخصی به حداقل رسیده‌اند.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => {
              if (item.id === tab) return;
              setData(null);
              setDataTab(null);
              setActionError(null);
              setActionMessage(null);
              setTab(item.id);
            }}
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

      <Card className="p-3 mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <span className="text-sm font-semibold">خروجی محدود:</span>
          <Button size="sm" variant="outline" onClick={() => void exportCsv('users')}>
            کاربران
          </Button>
          <Button size="sm" variant="outline" onClick={() => void exportCsv('payments')}>
            پرداخت‌ها
          </Button>
          <Button size="sm" variant="outline" onClick={() => void exportCsv('payouts')}>
            تسویه‌ها
          </Button>
          <Button size="sm" variant="outline" onClick={() => void exportCsv('audit')}>
            حسابرسی
          </Button>
        </div>
      </Card>

      {tab === 'reconciliation' && (
        <Card className="p-3 mb-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-48">
              <Input
                label="تاریخ (UTC)"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <Button onClick={() => void load()}>به‌روزرسانی</Button>
          </div>
        </Card>
      )}

      {error && <p className="text-sm text-coral-dark mb-3" role="alert">{error}</p>}
      {loading && <LoadingState title={fa.loading} />}

      {!loading && data && dataTab === tab && tab === 'summary' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5 overflow-x-auto">
            <h3 className="font-semibold mb-2">موجودی حساب‌های دفتر کل</h3>
            <table className="w-full text-sm">
              <caption className="sr-only">موجودی حساب‌ها</caption>
              <thead className="bg-neutral-chip">
                <tr>
                  <th scope="col" className="p-2 text-right">حساب</th>
                  <th scope="col" className="p-2 text-right">نوع</th>
                  <th scope="col" className="p-2 text-right">بدهکار</th>
                  <th scope="col" className="p-2 text-right">بستانکار</th>
                  <th scope="col" className="p-2 text-right">مانده</th>
                </tr>
              </thead>
              <tbody>
                {data.balances?.map((row: any) => (
                  <tr key={row.code}>
                    <td className="p-2 font-mono text-xs">{row.code}</td>
                    <td className="p-2">{row.type}</td>
                    <td className="p-2">{row.debits.toLocaleString('fa-IR')}</td>
                    <td className="p-2">{row.credits.toLocaleString('fa-IR')}</td>
                    <td className="p-2">{row.balance.toLocaleString('fa-IR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold mb-2">پرداخت‌ها بر اساس وضعیت</h3>
            <ul className="space-y-1 text-sm">
              {data.paymentsByStatus?.map((row: any) => (
                <li key={row.status}>
                  <StatusBadge status={row.status} />{' '}
                  {row._count._all} مورد — مبلغ{' '}
                  {(row._sum.amount ?? 0).toLocaleString('fa-IR')} ریال
                </li>
              ))}
            </ul>
            <h3 className="font-semibold mt-4 mb-2">بازپرداخت‌ها</h3>
            <p className="text-sm">
              {data.refunds?.count ?? 0} تراکنش —{' '}
              {(data.refunds?.amount ?? 0).toLocaleString('fa-IR')} ریال
            </p>
          </Card>
        </div>
      )}

      {!loading && data && dataTab === tab && tab === 'transactions' && (
        <Card className="p-0 overflow-x-auto">
          {data.data?.length === 0 ? (
            <div className="p-8"><EmptyState title="تراکنشی نیست" /></div>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">تراکنش‌های مالی</caption>
              <thead className="bg-neutral-chip">
                <tr>
                  <th scope="col" className="p-2 text-right">شناسه</th>
                  <th scope="col" className="p-2 text-right">نوع</th>
                  <th scope="col" className="p-2 text-right">مبلغ</th>
                  <th scope="col" className="p-2 text-right">ارتباط</th>
                  <th scope="col" className="p-2 text-right">زمان</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((row: any) => (
                  <tr key={row.id}>
                    <td className="p-2 font-mono text-xs">{row.id}</td>
                    <td className="p-2">{row.type}</td>
                    <td className="p-2">{row.amount.toLocaleString('fa-IR')}</td>
                    <td className="p-2">
                      {row.payment
                        ? `${row.payment.type}/${row.payment.status}`
                        : '—'}
                    </td>
                    <td className="p-2">
                      {new Date(row.createdAt).toLocaleString('fa-IR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {!loading && data && dataTab === tab && tab === 'ledger' && (
        <Card className="p-0 overflow-x-auto">
          {data.data?.length === 0 ? (
            <div className="p-8"><EmptyState title="رویداد دفتر کل نیست" /></div>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">تراکنش‌های دفتر کل</caption>
              <thead className="bg-neutral-chip">
                <tr>
                  <th scope="col" className="p-2 text-right">مرجع</th>
                  <th scope="col" className="p-2 text-right">حساب</th>
                  <th scope="col" className="p-2 text-right">بدهکار</th>
                  <th scope="col" className="p-2 text-right">بستانکار</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((transaction: any) =>
                  transaction.entries.map((entry: any) => (
                    <tr key={entry.id}>
                      <td className="p-2">
                        {transaction.referenceType}
                        <div className="text-xs text-muted-foreground">
                          {transaction.id}
                        </div>
                      </td>
                      <td className="p-2 font-mono text-xs">
                        {entry.account.code}
                      </td>
                      <td className="p-2">{entry.debit.toLocaleString('fa-IR')}</td>
                      <td className="p-2">{entry.credit.toLocaleString('fa-IR')}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {!loading && data && dataTab === tab && tab === 'reconciliation' && (
        <Card className="p-5">
          <h3 className="font-semibold mb-2">مغایرت‌گیری {data.date}</h3>
          <dl className="grid gap-2 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-muted-foreground">مجموع رکورد ارائه‌دهنده</dt>
              <dd>{data.provider?.total?.toLocaleString('fa-IR')} ریال</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">مجموع دفتر کل</dt>
              <dd>{data.ledger?.total?.toLocaleString('fa-IR')} ریال</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">مغایرت</dt>
              <dd>{data.variance?.toLocaleString('fa-IR')} ریال</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">وضعیت</dt>
              <dd><StatusBadge status={data.status} /></dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">{data.note}</p>
        </Card>
      )}

      {!loading && data && dataTab === tab && tab === 'disputes' && (
        <Card className="p-0 overflow-x-auto">
          {data.length === 0 ? (
            <div className="p-8"><EmptyState title="اختلافی ثبت نشده است" /></div>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">اختلاف‌ها و گزارش‌های مالی</caption>
              <thead className="bg-neutral-chip">
                <tr>
                  <th scope="col" className="p-2 text-right">هدف</th>
                  <th scope="col" className="p-2 text-right">دسته</th>
                  <th scope="col" className="p-2 text-right">شدت</th>
                  <th scope="col" className="p-2 text-right">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {data.map((report: any) => (
                  <tr key={report.id}>
                    <td className="p-2">
                      {report.targetType} —{' '}
                      <span className="font-mono text-xs">{report.targetId}</span>
                    </td>
                    <td className="p-2">{report.category}</td>
                    <td className="p-2">{report.severity}</td>
                    <td className="p-2"><StatusBadge status={report.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {!loading && data && dataTab === tab && tab === 'refunds' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-semibold mb-2">پرداخت‌های بازپرداخت‌شده</h3>
            {data.payments?.length === 0 ? (
              <EmptyState title="بازپرداختی نیست" />
            ) : (
              <ul className="space-y-2 text-sm">
                {data.payments.map((payment: any) => (
                  <li key={payment.id} className="rounded-card border border-hairline p-2">
                    <span className="font-mono text-xs">{payment.id}</span> —{' '}
                    {payment.amount.toLocaleString('fa-IR')} ریال —{' '}
                    <StatusBadge status={payment.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold mb-2">تراکنش‌های بازپرداخت</h3>
            {data.transactions?.length === 0 ? (
              <EmptyState title="تراکنشی نیست" />
            ) : (
              <ul className="space-y-2 text-sm">
                {data.transactions.map((transaction: any) => (
                  <li key={transaction.id} className="rounded-card border border-hairline p-2">
                    {transaction.type} —{' '}
                    {transaction.amount.toLocaleString('fa-IR')} ریال —{' '}
                    {new Date(transaction.createdAt).toLocaleString('fa-IR')}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {!loading && data && dataTab === tab && tab === 'payouts' && (
        <Card className="p-0 overflow-x-auto">
          {data.length === 0 ? (
            <div className="p-8"><EmptyState title="درخواست تسویه‌ای نیست" /></div>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">درخواست‌های تسویه</caption>
              <thead className="bg-neutral-chip">
                <tr>
                  <th scope="col" className="p-2 text-right">کاربر</th>
                  <th scope="col" className="p-2 text-right">مبلغ</th>
                  <th scope="col" className="p-2 text-right">وضعیت</th>
                  <th scope="col" className="p-2 text-right">درگاه</th>
                  <th scope="col" className="p-2 text-right">زمان</th>
                </tr>
              </thead>
              <tbody>
                {data.map((payout: any) => (
                  <tr key={payout.id}>
                    <td className="p-2">{payout.user.username}</td>
                    <td className="p-2">{payout.amount.toLocaleString('fa-IR')}</td>
                    <td className="p-2"><StatusBadge status={payout.status} /></td>
                    <td className="p-2">{payout.payoutAccount?.provider ?? '—'}</td>
                    <td className="p-2">
                      {new Date(payout.createdAt).toLocaleString('fa-IR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {!loading && data && dataTab === tab && tab === 'manual-card' && (
        <div className="space-y-3">
          {actionError && (
            <p className="text-sm text-coral-dark" role="alert">
              {actionError}
            </p>
          )}
          {actionMessage && (
            <p className="text-sm text-teal-dark" role="status">
              {actionMessage}
            </p>
          )}
          <Card className="p-0 overflow-x-auto">
            {data.length === 0 ? (
              <div className="p-8">
                <EmptyState title={fa.manualCardEmpty} />
              </div>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">{fa.manualCardTitle}</caption>
                <thead className="bg-neutral-chip">
                  <tr>
                    <th scope="col" className="p-2 text-right">
                      {fa.manualCardTrackingHeader}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.manualCardLearner}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.manualCardTutor}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.course}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.amount}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.manualCardStatus}
                    </th>
                    <th scope="col" className="p-2 text-right">
                      {fa.manualCardActions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((payment: any) => (
                    <tr
                      key={payment.id}
                      data-payment-tracking={
                        payment.trackingCode || payment.id
                      }
                    >
                      <td className="p-2">
                        <span className="font-mono text-xs">
                          {payment.trackingCode || '—'}
                        </span>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {payment.id}
                        </div>
                      </td>
                      <td className="p-2">
                        {payment.booking?.learner?.username ??
                          payment.booking?.learner?.name ??
                          '—'}
                      </td>
                      <td className="p-2">
                        {payment.booking?.tutor?.username ??
                          payment.booking?.tutor?.name ??
                          '—'}
                      </td>
                      <td className="p-2">
                        {payment.booking?.ad?.courseTitle ?? '—'}
                      </td>
                      <td className="p-2">
                        {payment.amount.toLocaleString('fa-IR')}
                      </td>
                      <td className="p-2">
                        <StatusBadge status={payment.status} />
                      </td>
                      <td className="p-2">
                        {payment.status === 'pending' ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              isLoading={actingId === payment.id}
                              disabled={actingId !== null}
                              onClick={() =>
                                void reviewManualCard(payment.id, 'confirm')
                              }
                            >
                              {fa.manualCardConfirm}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actingId !== null}
                              onClick={() =>
                                void reviewManualCard(payment.id, 'reject')
                              }
                            >
                              {fa.manualCardReject}
                            </Button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {dialog}
    </main>
  );
}
