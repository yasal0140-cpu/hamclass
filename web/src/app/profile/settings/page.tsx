'use client';
import { apiBase } from '../../../lib/api-url';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import UniversityPicker from '@/components/UniversityPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Avatar } from '@/components/ui/Avatar';
import { LoadingState, NoPermissionState } from '@/components/StatusStates';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';
import { containsProhibitedPublicText } from 'shared';

type ProfileForm = {
  name: string;
  username: string;
  universityId: string;
  universityName: string;
  major: string;
  biography: string;
  avatarUrl: string | null;
};

const emptyProfile: ProfileForm = {
  name: '',
  username: '',
  universityId: '',
  universityName: '',
  major: '',
  biography: '',
  avatarUrl: null,
};

export default function ProfileSettingsPage() {
  const router = useRouter();
  const [form, setForm] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const apiUrl = apiBase();
    const controller = new AbortController();
    fetch(`${apiUrl}/api/v1/profile/me`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign(
            `/login?returnTo=${encodeURIComponent('/profile/settings')}`,
          );
          return;
        }
        if (!response.ok) {
          const failure = await parseApiError(response, fa.loadingError);
          throw new Error(failure.message);
        }
        const profile = await response.json();
        setForm({
          name: profile.name || '',
          username: profile.username || '',
          universityId: profile.universityId || '',
          universityName: profile.university || '',
          major: profile.major || '',
          biography: profile.biography || '',
          avatarUrl: profile.avatarUrl || null,
        });
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : fa.loadingError,
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const update = (field: keyof ProfileForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setSaved(false);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    setSaved(false);
    try {
      if (
        [form.name, form.major, form.biography].some((value) =>
          containsProhibitedPublicText(value),
        )
      ) {
        setError(fa.publicTextBlocked);
        return;
      }
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/profile/me`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: form.name,
          username: form.username,
          universityId: form.universityId || null,
          major: form.major,
          biography: form.biography,
        }),
      });
      if (response.status === 401) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/profile/settings')}`,
        );
        return;
      }
      if (!response.ok) {
        const failure = await parseApiError(response, fa.submitError);
        setFieldErrors(failure.fieldErrors);
        setError(failure.message);
        return;
      }
      const updated = await response.json();
      setForm((current) => ({
        ...current,
        universityName: updated.university || '',
      }));
      setSaved(true);
    } catch {
      setError(fa.submitError);
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const formData = new FormData();
      formData.append('avatar', file);
      const response = await fetch(`${apiUrl}/api/v1/avatar/upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.avatarUploadFailed);
        setError(failure.message);
        return;
      }
      const result = await response.json();
      setForm((current) => ({ ...current, avatarUrl: result.avatarUrl }));
      setSaved(false);
    } catch {
      setError(fa.avatarUploadFailed);
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  };

  const removeAvatar = async () => {
    setUploadingAvatar(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/avatar/me`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) {
        const failure = await parseApiError(response, fa.avatarUploadFailed);
        setError(failure.message);
        return;
      }
      setForm((current) => ({ ...current, avatarUrl: null }));
      setSaved(false);
    } catch {
      setError(fa.avatarUploadFailed);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const signOut = async (allDevices: boolean) => {
    setSigningOut(true);
    setError(null);
    try {
      const apiUrl = apiBase();
      const response = await fetch(
        `${apiUrl}/api/v1/users/${allDevices ? 'logout-all' : 'logout'}`,
        { method: 'POST', credentials: 'include' },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.loginFailed);
        setError(failure.message);
        return;
      }
      router.push('/login');
    } catch {
      setError(fa.loginFailed);
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4" id="main-content">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <section className="mx-auto max-w-2xl space-y-6">
        <nav className="mb-4">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.home}
          </Link>
        </nav>
        <h1 className="text-2xl font-bold">{fa.profileSettings}</h1>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => signOut(false)}
            className="rounded-card border px-3 py-2 text-sm disabled:opacity-50"
          >
            {fa.signOut}
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => signOut(true)}
            className="rounded-card border px-3 py-2 text-sm disabled:opacity-50"
          >
            {fa.signOutAllDevices}
          </button>
        </div>
        {error === fa.noPermission ? (
          <Card className="p-4 border-red-200 bg-red-50">
            <p className="text-sm text-red-900">{fa.noPermission}</p>
          </Card>
        ) : (
          error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )
        )}
        {saved && (
          <p role="status" className="text-sm text-green-700">
            {fa.profileSaved}
          </p>
        )}

        <Card className="p-6">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="shrink-0 relative">
              {form.avatarUrl ? (
                <img
                  src={form.avatarUrl}
                  alt={fa.avatar}
                  className="w-24 h-24 rounded-full object-cover border"
                />
              ) : (
                <Avatar
                  size="lg"
                  fallback={(form.username || '?').charAt(0).toUpperCase()}
                />
              )}
              {form.avatarUrl && (
                <button
                  type="button"
                  onClick={removeAvatar}
                  disabled={uploadingAvatar}
                  className="absolute -right-1 -bottom-1 rounded-full bg-destructive px-2 py-1 text-xs text-white disabled:opacity-50"
                  aria-label={fa.avatarRemove}
                >
                  ✕
                </button>
              )}
            </div>
            <div className="flex-1">
              <label
                htmlFor="avatarInput"
                className="mb-1 block text-sm font-medium"
              >
                {fa.avatar}
              </label>
              <input
                id="avatarInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={uploadAvatar}
                disabled={uploadingAvatar}
                className="block w-full text-sm text-muted-foreground
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-primary file:text-primary-foreground
                  hover:file:bg-primary-foreground hover:file:text-primary"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {fa.avatarHelp}
              </p>
            </div>
          </div>
        </Card>

        <form onSubmit={save} className="space-y-4">
          <Input
            label={fa.fullName}
            id="name"
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            required
            error={fieldErrors.name}
          />
          <Input
            label={fa.username}
            id="username"
            value={form.username}
            onChange={(event) => update('username', event.target.value)}
            required
            error={fieldErrors.username}
          />
          <UniversityPicker
            id="universityId"
            label={fa.university}
            value={form.universityId}
            selectedName={form.universityName}
            onChange={(universityId) => update('universityId', universityId)}
          />
          {fieldErrors.universityId && (
            <p role="alert" className="text-xs text-coral-dark">
              {fieldErrors.universityId}
            </p>
          )}
          <Input
            label={fa.majorOptional}
            id="major"
            value={form.major}
            onChange={(event) => update('major', event.target.value)}
            error={fieldErrors.major}
          />
          <div className="space-y-2">
            <label
              htmlFor="biography"
              className="mb-1 block text-sm font-medium"
            >
              {fa.bioOptional}
            </label>
            <textarea
              id="biography"
              value={form.biography}
              onChange={(event) => update('biography', event.target.value)}
              maxLength={500}
              rows={5}
              className="w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            <p className="text-xs text-muted-foreground">
              {form.biography.length}/۵۰۰
            </p>
            {fieldErrors.biography && (
              <p role="alert" className="text-xs text-coral-dark">
                {fieldErrors.biography}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-card bg-primary px-4 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {saving ? fa.loading : fa.save}
          </button>
        </form>
      </section>
    </main>
  );
}
