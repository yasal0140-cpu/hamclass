'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Textarea } from '@/components/ui/Textarea';
import { EmptyState, LoadingState } from '@/components/StatusStates';
import { useReauth } from '@/components/admin/Reauth';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type SearchUser = {
  id: string;
  username: string;
  name: string | null;
  status: string;
  role: string;
  emailVerified: boolean;
  createdAt: string;
  userRoles: { role: { name: string } }[];
};

type Note = {
  id: string;
  body: string;
  createdAt: string;
  author: { username: string; name: string | null };
};

type Profile = {
  user: SearchUser & {
    email: string;
    university: string | null;
    major: string | null;
    moderationReason: string | null;
    adultConfirmedAt: string | null;
    updatedAt: string;
    _count: {
      ads: number;
      learnerBookings: number;
      tutorBookings: number;
      paymentsCreated: number;
    };
  };
  notes: Note[];
  moderation: {
    id: string;
    action: string;
    reason: string | null;
    createdAt: string;
    actor: { username: string };
  }[];
};

const ROLE_OPTIONS = [
  { value: 'moderator', label: 'moderator — بازبینی محتوا' },
  { value: 'support', label: 'support — پشتیبانی' },
  { value: 'finance-admin', label: 'finance-admin — مالی' },
  { value: 'super-admin', label: 'super-admin — مدیر ارشد' },
];

export default function AdminUsersPage() {
  const { fetchWithReauth, dialog } = useReauth();
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [role, setRole] = useState('support');
  const [roleConfirmOpen, setRoleConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadProfile = useCallback(
    async (userId: string) => {
      setProfileLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${apiBase()}/api/v1/admin/users/${encodeURIComponent(userId)}/profile`,
          { credentials: 'include' },
        );
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        setProfile((await response.json()) as Profile);
      } catch (requestError) {
        setProfile(null);
        setError(
          requestError instanceof Error ? requestError.message : fa.loadingError,
        );
      } finally {
        setProfileLoading(false);
      }
    },
    [],
  );

  const search = useCallback(async (value: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/admin/users/search?q=${encodeURIComponent(value)}&limit=25`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      setUsers((await response.json()) as SearchUser[]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void search('');
  }, [search]);

  const selectUser = async (user: SearchUser) => {
    setSelectedId(user.id);
    setNotice(null);
    setRole('support');
    await loadProfile(user.id);
  };

  const mutate = async (path: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchWithReauth(
        `${apiBase()}${path}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loadingError);
        throw new Error(failure.message);
      }
      return response;
    } finally {
      setBusy(false);
    }
  };

  const suspend = async () => {
    if (!selectedId || !suspendReason.trim()) return;
    try {
      await mutate(`/api/v1/admin/users/${encodeURIComponent(selectedId)}/suspend`, {
        reason: suspendReason.trim(),
      });
      setSuspendOpen(false);
      setSuspendReason('');
      setNotice('کاربر تعلیق شد و نشست‌های فعالش بسته شد.');
      await Promise.all([loadProfile(selectedId), search(query)]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  const activate = async () => {
    if (!selectedId) return;
    try {
      await mutate(`/api/v1/admin/users/${encodeURIComponent(selectedId)}/activate`);
      setNotice('حساب کاربر فعال شد.');
      await Promise.all([loadProfile(selectedId), search(query)]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  const addNote = async () => {
    if (!selectedId || !noteBody.trim()) return;
    try {
      await mutate(`/api/v1/admin/users/${encodeURIComponent(selectedId)}/notes`, {
        body: noteBody.trim(),
      });
      setNoteBody('');
      setNotice('یادداشت داخلی ثبت شد.');
      await loadProfile(selectedId);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  const changeRole = async () => {
    if (!selectedId) return;
    try {
      await mutate(`/api/v1/admin/users/${encodeURIComponent(selectedId)}/role`, {
        role,
      });
      setRoleConfirmOpen(false);
      setNotice('نقش کاربر تغییر کرد و رویداد حسابرسی ثبت شد.');
      await Promise.all([loadProfile(selectedId), search(query)]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  return (
    <main id="main-content">
      <h2 className="text-xl font-bold mb-4">کاربران</h2>
      <Card className="p-4 mb-4">
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void search(query);
          }}
        >
          <div className="flex-1">
            <Input
              label="جست‌وجوی نام کاربری، نام یا ایمیل"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="مثلاً tutor_math"
            />
          </div>
          <Button type="submit" isLoading={loading}>
            جست‌وجو
          </Button>
        </form>
      </Card>

      {error && (
        <p className="text-sm text-coral-dark mb-4" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-green-700 mb-4" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <LoadingState title={fa.loading} />
      ) : users.length === 0 ? (
        <Card className="p-8">
          <EmptyState title="کاربری یافت نشد" />
        </Card>
      ) : (
        <Card className="p-0 overflow-x-auto mb-4">
          <table className="w-full text-sm">
            <caption className="sr-only">
              نتایج جست‌وجوی کاربران مدیریت
            </caption>
            <thead className="bg-neutral-chip">
              <tr>
                <th scope="col" className="p-3 text-right">نام کاربری</th>
                <th scope="col" className="p-3 text-right">نام</th>
                <th scope="col" className="p-3 text-right">وضعیت</th>
                <th scope="col" className="p-3 text-right">نقش‌ها</th>
                <th scope="col" className="p-3 text-right">ایمیل تأیید</th>
                <th scope="col" className="p-3 text-right">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className={selectedId === user.id ? 'bg-accent' : undefined}
                >
                  <td className="p-3 font-mono">{user.username}</td>
                  <td className="p-3">{user.name ?? '—'}</td>
                  <td className="p-3">
                    <StatusBadge status={user.status} />
                  </td>
                  <td className="p-3">
                    {user.userRoles.map((item) => item.role.name).join(', ') ||
                      '—'}
                  </td>
                  <td className="p-3">
                    {user.emailVerified ? 'بله' : 'خیر'}
                  </td>
                  <td className="p-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void selectUser(user)}
                    >
                      مشاهده پرونده
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {profileLoading && <LoadingState title={fa.loading} />}

      {profile && !profileLoading && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">
                  {profile.user.name ?? profile.user.username}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {profile.user.email} — {profile.user.username}
                </p>
              </div>
              <StatusBadge status={profile.user.status} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">دانشگاه</dt>
                <dd>{profile.user.university ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">رشته</dt>
                <dd>{profile.user.major ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">آگهی‌ها</dt>
                <dd>{profile.user._count.ads}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">رزروها</dt>
                <dd>
                  {profile.user._count.learnerBookings} /{' '}
                  {profile.user._count.tutorBookings}
                </dd>
              </div>
            </dl>
            {profile.user.moderationReason && (
              <p className="mt-3 text-sm text-coral-dark">
                دلیل تعلیق: {profile.user.moderationReason}
              </p>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              {profile.user.status === 'suspended' ? (
                <Button onClick={() => void activate()} isLoading={busy}>
                  فعال‌سازی حساب
                </Button>
              ) : (
                <Button
                  variant="gold"
                  onClick={() => setSuspendOpen(true)}
                  disabled={busy}
                >
                  تعلیق حساب
                </Button>
              )}
            </div>

            <div className="mt-6 border-t border-hairline pt-4">
              <h4 className="font-semibold mb-2">تغییر نقش</h4>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Select
                    label="نقش جدید"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  variant="outline"
                  onClick={() => setRoleConfirmOpen(true)}
                  disabled={busy}
                >
                  اعمال نقش
                </Button>
              </div>
            </div>
          </Card>

          <div className="space-y-4">
            <Card className="p-5">
              <h4 className="font-semibold mb-2">یادداشت داخلی</h4>
              <Textarea
                label="یادداشت (فقط برای کارکنان)"
                value={noteBody}
                onChange={(event) => setNoteBody(event.target.value)}
                maxLength={4000}
              />
              <Button
                className="mt-2"
                size="sm"
                onClick={() => void addNote()}
                disabled={busy || !noteBody.trim()}
              >
                ثبت یادداشت
              </Button>
              <ul className="mt-4 space-y-3">
                {profile.notes.length === 0 && (
                  <li className="text-sm text-muted-foreground">
                    یادداشتی ثبت نشده است.
                  </li>
                )}
                {profile.notes.map((note) => (
                  <li key={note.id} className="rounded-card border border-hairline p-3">
                    <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {note.author.username} —{' '}
                      {new Date(note.createdAt).toLocaleString('fa-IR')}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-5">
              <h4 className="font-semibold mb-2">سابقه بازبینی</h4>
              <ul className="space-y-2 text-sm">
                {profile.moderation.length === 0 && (
                  <li className="text-muted-foreground">سابقه‌ای نیست.</li>
                )}
                {profile.moderation.map((action) => (
                  <li key={action.id}>
                    <span className="font-medium">{action.action}</span> —{' '}
                    {action.actor.username} —{' '}
                    {new Date(action.createdAt).toLocaleString('fa-IR')}
                    {action.reason ? ` — ${action.reason}` : ''}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      <Modal
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title="تعلیق حساب کاربر"
      >
        <p className="text-sm text-muted-foreground">
          با تعلیق، همه نشست‌های فعال کاربر بسته می‌شود. دلیل برای کاربر و
          حسابرسی ثبت می‌شود.
        </p>
        <Input
          label="دلیل تعلیق"
          value={suspendReason}
          onChange={(event) => setSuspendReason(event.target.value)}
        />
        <div className="flex gap-2">
          <Button
            variant="gold"
            onClick={() => void suspend()}
            isLoading={busy}
            disabled={!suspendReason.trim()}
          >
            تأیید تعلیق
          </Button>
          <Button variant="outline" onClick={() => setSuspendOpen(false)}>
            انصراف
          </Button>
        </div>
      </Modal>

      <Modal
        open={roleConfirmOpen}
        onClose={() => setRoleConfirmOpen(false)}
        title="تغییر نقش کاربر"
      >
        <p className="text-sm">
          نقش جدید: <strong>{role}</strong>. این اقدام در رویدادهای حسابرسی
          ثبت می‌شود.
        </p>
        <div className="flex gap-2">
          <Button onClick={() => void changeRole()} isLoading={busy}>
            تأیید تغییر نقش
          </Button>
          <Button variant="outline" onClick={() => setRoleConfirmOpen(false)}>
            انصراف
          </Button>
        </div>
      </Modal>

      {dialog}
    </main>
  );
}
