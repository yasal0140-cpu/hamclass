'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { useReauth } from '@/components/admin/Reauth';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type EffectiveSetting = {
  key: string;
  value: string;
  version: number;
  effectiveAt: string;
  finance: boolean;
};

type SettingVersion = {
  id: string;
  key: string;
  value: string;
  version: number;
  status: string;
  effectiveAt: string;
  createdAt: string;
  createdBy: { username: string; name: string | null } | null;
  approvedBy: { username: string; name: string | null } | null;
};

const LABELS: Record<string, string> = {
  commission_rate: 'کمیسیون پلتفرم (٪)',
  currency_display: 'ارز نمایش (toman/rial)',
  price_min: 'حداقل قیمت آگهی (ریال)',
  price_max: 'حداکثر قیمت آگهی (ریال)',
  booking_expiry_minutes: 'مهلت درخواست رزرو (دقیقه)',
  payment_expiry_minutes: 'مهلت پرداخت (دقیقه)',
  reminder_offsets_minutes: 'یادآورها (دقیقه، با کاما)',
  release_delay_hours: 'تأخیر آزادسازی (ساعت)',
  checkout_paused: 'توقف پرداخت جدید (true/false)',
};

export default function AdminSettingsPage() {
  const { fetchWithReauth, dialog } = useReauth();
  const [effective, setEffective] = useState<Record<string, EffectiveSetting>>({});
  const [versions, setVersions] = useState<SettingVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [key, setKey] = useState('commission_rate');
  const [value, setValue] = useState('12');
  const [effectiveAt, setEffectiveAt] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/admin/settings`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      const data = (await response.json()) as {
        effective: Record<string, EffectiveSetting>;
        versions: SettingVersion[];
      };
      setEffective(data.effective);
      setVersions(data.versions);
    } catch (requestError) {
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

  const change = async (nextKey: string, nextValue: string, when = '') => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchWithReauth(`${apiBase()}/api/v1/admin/settings`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: nextKey,
          value: nextValue,
          ...(when ? { effectiveAt: new Date(when).toISOString() } : {}),
        }),
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setNotice(
        versions.some((item) => item.key === nextKey && item.status === 'pending')
          ? 'نسخه جدید ثبت شد و در انتظار تأیید دوم است.'
          : 'نسخه جدید ثبت شد.',
      );
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setBusy(false);
    }
  };

  const act = async (id: string, action: 'approve' | 'reject') => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchWithReauth(
        `${apiBase()}/api/v1/admin/settings/${encodeURIComponent(id)}/${action}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            action === 'reject' ? { reason: 'رد شده در کنسول مدیریت' } : {},
          ),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setNotice(action === 'approve' ? 'نسخه تأیید شد.' : 'نسخه رد شد.');
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main id="main-content"><LoadingState title={fa.loading} /></main>;

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-4">تنظیمات نسخه‌دار</h2>
      <p className="text-sm text-muted-foreground mb-4">
        هر تغییر یک نسخه جدید با تاریخ اعمال می‌سازد. تنظیمات مالی تا تأیید
        finance-admin یا super-admin دیگر در انتظار می‌مانند. معاملات تاریخی
        اسنپ‌شات خود را نگه می‌دارند. MFA خارج از دامنه این پروژه است؛ به جای آن
        تأیید مجدد رمز عبور الزامی است.
      </p>

      {error && <p className="text-sm text-coral-dark mb-3" role="alert">{error}</p>}
      {notice && <p className="text-sm text-green-700 mb-3" role="status">{notice}</p>}

      <Card className="p-5 mb-4 overflow-x-auto">
        <h3 className="font-semibold mb-3">مقادیر مؤثر</h3>
        <table className="w-full text-sm">
          <caption className="sr-only">مقادیر مؤثر تنظیمات</caption>
          <thead className="bg-neutral-chip">
            <tr>
              <th scope="col" className="p-2 text-right">کلید</th>
              <th scope="col" className="p-2 text-right">مقدار</th>
              <th scope="col" className="p-2 text-right">نسخه</th>
              <th scope="col" className="p-2 text-right">مالی</th>
              <th scope="col" className="p-2 text-right">تاریخ اعمال</th>
            </tr>
          </thead>
          <tbody>
            {Object.values(effective).map((setting) => (
              <tr key={setting.key}>
                <td className="p-2">
                  <span className="font-mono text-xs">{setting.key}</span>
                  <div className="text-xs text-muted-foreground">
                    {LABELS[setting.key] ?? ''}
                  </div>
                </td>
                <td className="p-2">{setting.value}</td>
                <td className="p-2">{setting.version}</td>
                <td className="p-2">{setting.finance ? 'بله' : 'خیر'}</td>
                <td className="p-2">
                  {new Date(setting.effectiveAt).toLocaleString('fa-IR')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold mb-3">ثبت تغییر</h3>
          <Select
            label="کلید تنظیم"
            value={key}
            onChange={(event) => {
              const next = event.target.value;
              setKey(next);
              setValue(effective[next]?.value ?? '');
            }}
          >
            {Object.keys(effective).map((settingKey) => (
              <option key={settingKey} value={settingKey}>
                {LABELS[settingKey] ?? settingKey}
              </option>
            ))}
          </Select>
          <div className="mt-3">
            <Input
              label="مقدار جدید"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <div className="mt-3">
            <Input
              label="تاریخ اعمال (اختیاری)"
              type="datetime-local"
              value={effectiveAt}
              onChange={(event) => setEffectiveAt(event.target.value)}
              helper="خالی یعنی اعمال فوری."
            />
          </div>
          <Button
            className="mt-3"
            onClick={() => void change(key, value, effectiveAt)}
            isLoading={busy}
            disabled={!value.trim()}
          >
            ثبت نسخه جدید
          </Button>

          <div className="mt-6 border-t border-hairline pt-4">
            <h4 className="font-semibold mb-2">توقف فروش</h4>
            <p className="text-xs text-muted-foreground mb-2">
              پرداخت‌های جدید موقتاً مسدود می‌شود؛ مشاهده و مرور سایت ادامه
              دارد.
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="gold"
                onClick={() => void change('checkout_paused', 'true')}
                isLoading={busy}
              >
                توقف پرداخت
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void change('checkout_paused', 'false')}
                isLoading={busy}
              >
                فعال‌سازی پرداخت
              </Button>
            </div>
            <p className="mt-2 text-xs">
              وضعیت فعلی:{' '}
              <strong>{effective.checkout_paused?.value ?? 'false'}</strong>
            </p>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold mb-3">نسخه‌ها</h3>
          {versions.length === 0 ? (
            <EmptyState title="نسخه‌ای ثبت نشده است" />
          ) : (
            <ul className="space-y-3">
              {versions.map((version) => (
                <li
                  key={version.id}
                  className="rounded-card border border-hairline p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {LABELS[version.key] ?? version.key} — v{version.version}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {version.createdBy?.username ?? '—'} —{' '}
                        {new Date(version.createdAt).toLocaleString('fa-IR')} —
                        اعمال: {new Date(version.effectiveAt).toLocaleString('fa-IR')}
                      </p>
                    </div>
                    <StatusBadge status={version.status} />
                  </div>
                  <p className="mt-2 text-sm">مقدار: {version.value}</p>
                  {version.status === 'pending' && (
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => void act(version.id, 'approve')}
                        isLoading={busy}
                      >
                        تأیید
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void act(version.id, 'reject')}
                        isLoading={busy}
                      >
                        رد
                      </Button>
                    </div>
                  )}
                  {version.approvedBy && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      تأییدکننده: {version.approvedBy.username}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {dialog}
    </main>
  );
}
