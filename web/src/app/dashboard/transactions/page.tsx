'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatTehranTime, formatToman } from 'shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/StatusStates';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type PaymentItem = {
  id: string;
  type: string;
  amount: number;
  commission: number;
  tutorShare: number;
  status: string;
  provider: string;
  createdAt: string;
  bookingId: string | null;
  booking?: {
    id: string;
    status: string;
    ad?: { id: string; courseTitle: string } | null;
  } | null;
  resourceOrder?: {
    id: string;
    status: string;
    price: number;
    resource?: { id: string; title: string; course: string } | null;
  } | null;
};

type LedgerRow = {
  id: string;
  accountCode: string;
  accountType: string;
  debit: number;
  credit: number;
  createdAt: string;
  referenceType: string;
  referenceId: string | null;
  idempotencyKey: string;
};

const providerLabels: Record<string, string> = {
  fake: 'درگاه آزمایشی',
  manual_card: 'کارت به کارت',
};

export default function TransactionsPage() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/payments/mine`, {
        credentials: 'include',
      });
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/dashboard/transactions')}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const data = (await response.json()) as {
        payments: PaymentItem[];
        ledger: LedgerRow[];
      };
      setPayments(data.payments || []);
      setLedger(data.ledger || []);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <ErrorState
          title={error}
          action={
            <Button className="mt-4" onClick={() => void load()}>
              {fa.tryAgain}
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-4xl space-y-8">
        <h1 className="text-2xl font-bold">{fa.transactions}</h1>

        <section aria-labelledby="payments-heading" className="space-y-4">
          <h2 id="payments-heading" className="text-lg font-semibold">
            {fa.transactionsPayments}
          </h2>
          {payments.length === 0 ? (
            <Card className="p-8 text-center">
              <EmptyState title={fa.noPaymentsYet} />
            </Card>
          ) : (
            <div className="space-y-4">
              {payments.map((payment) => {
                const bookingTitle = payment.booking?.ad?.courseTitle;
                const resourceTitle = payment.resourceOrder?.resource?.title;
                return (
                  <Card key={payment.id} className="p-5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">
                          {bookingTitle || resourceTitle || '—'}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          {payment.type === 'resource'
                            ? fa.paymentTypeResource
                            : fa.paymentTypeClass}{' '}
                          ·{' '}
                          {providerLabels[payment.provider] ||
                            payment.provider}
                        </p>
                      </div>
                      <StatusBadge status={payment.status} size="md" />
                    </div>
                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div>
                        <dt className="text-muted-foreground">{fa.amount}</dt>
                        <dd className="font-medium">
                          {formatToman(payment.amount)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {fa.commissionAmount}
                        </dt>
                        <dd>{formatToman(payment.commission)}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {fa.tutorShare}
                        </dt>
                        <dd>{formatToman(payment.tutorShare)}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {fa.dateLabel}
                        </dt>
                        <dd>
                          {formatTehranTime(new Date(payment.createdAt))}
                        </dd>
                      </div>
                    </dl>
                    {payment.booking && (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/booking/${encodeURIComponent(payment.booking.id)}`}
                        >
                          {fa.viewDetails}
                        </Link>
                      </Button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section aria-labelledby="ledger-heading" className="space-y-4">
          <h2 id="ledger-heading" className="text-lg font-semibold">
            {fa.transactionsLedger}
          </h2>
          {ledger.length === 0 ? (
            <Card className="p-8 text-center">
              <EmptyState title={fa.noLedgerYet} />
            </Card>
          ) : (
            <Card className="p-5 overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-hairline text-muted-foreground">
                    <th className="p-2">{fa.ledgerAccount}</th>
                    <th className="p-2">{fa.debit}</th>
                    <th className="p-2">{fa.credit}</th>
                    <th className="p-2">{fa.ledgerReference}</th>
                    <th className="p-2">{fa.dateLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id} className="border-b border-hairline last:border-0">
                      <td className="p-2 font-mono text-xs">
                        {row.accountCode}
                      </td>
                      <td className="p-2">{formatToman(row.debit)}</td>
                      <td className="p-2">{formatToman(row.credit)}</td>
                      <td className="p-2 text-xs">
                        {row.referenceType}
                        {row.referenceId ? ` · ${row.referenceId}` : ''}
                      </td>
                      <td className="p-2">
                        {formatTehranTime(new Date(row.createdAt))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>
      </div>
    </main>
  );
}
