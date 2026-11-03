'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import UniversityPicker from '../../../components/UniversityPicker';
import {
  LoadingState,
  NoPermissionState,
} from '../../../components/StatusStates';
import fa from '../../../locales/fa';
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
  const [saved, setSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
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
        if (!response.ok) throw new Error(fa.loadingError);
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
    setSaved(false);
    try {
      if (
        [form.name, form.major, form.biography].some((value) =>
          containsProhibitedPublicText(value),
        )
      ) {
        throw new Error(fa.publicTextBlocked);
      }
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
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
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(fa.submitError);
      }
      const updated = await response.json();
      setForm((current) => ({
        ...current,
        universityName: updated.university || '',
      }));
      setSaved(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error &&
          requestError.message === fa.publicTextBlocked
          ? fa.publicTextBlocked
          : fa.submitError,
      );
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
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const formData = new FormData();
      formData.append('avatar', file);
      const response = await fetch(`${apiUrl}/api/v1/avatar/upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      if (!response.ok) throw new Error(fa.avatarUploadFailed);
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
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/avatar/me`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) throw new Error(fa.avatarUploadFailed);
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
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(
        `${apiUrl}/api/v1/users/${allDevices ? 'logout-all' : 'logout'}`,
        { method: 'POST', credentials: 'include' },
      );
      if (!response.ok) throw new Error(fa.loginFailed);
      router.push('/login');
    } catch {
      setError(fa.loginFailed);
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4">
        <LoadingState title={fa.loading} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4">
      <section className="mx-auto max-w-2xl space-y-5">
        <nav>
          <Link href="/" className="text-primary hover:underline">
            {fa.home}
          </Link>
        </nav>
        <h1 className="text-2xl font-bold">{fa.profileSettings}</h1>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => signOut(false)}
            className="rounded border px-3 py-2 disabled:opacity-50"
          >
            {fa.signOut}
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => signOut(true)}
            className="rounded border px-3 py-2 disabled:opacity-50"
          >
            {fa.signOutAllDevices}
          </button>
        </div>
        {error === fa.noPermission ? (
          <NoPermissionState />
        ) : (
          error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )
        )}
        {saved && (
          <p role="status" className="text-green-700">
            {fa.profileSaved}
          </p>
        )}

        <div className="rounded-lg border p-4 flex items-center gap-4">
          <div className="shrink-0 relative">
            {form.avatarUrl ? (
              <img
                src={form.avatarUrl}
                alt={fa.avatar}
                className="w-24 h-24 rounded-full object-cover border"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                {form.username?.charAt(0)?.toUpperCase() || '?'}
              </div>
            )}
            {form.avatarUrl && (
              <button
                type="button"
                onClick={removeAvatar}
                disabled={uploadingAvatar}
                className="absolute -right-1 -bottom-1 rounded-full bg-red-600 px-2 py-1 text-xs text-white disabled:opacity-50"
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

        <form onSubmit={save} className="space-y-4">
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium">
              {fa.fullName}
            </label>
            <input
              id="name"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              minLength={2}
              maxLength={100}
              required
              className="w-full rounded-lg border p-2"
            />
          </div>
          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-sm font-medium"
            >
              {fa.username}
            </label>
            <input
              id="username"
              value={form.username}
              onChange={(event) => update('username', event.target.value)}
              minLength={3}
              maxLength={50}
              pattern="[A-Za-z0-9_]+"
              required
              className="w-full rounded-lg border p-2"
            />
          </div>
          <UniversityPicker
            id="universityId"
            label={fa.university}
            value={form.universityId}
            selectedName={form.universityName}
            onChange={(universityId) => update('universityId', universityId)}
          />
          <div>
            <label htmlFor="major" className="mb-1 block text-sm font-medium">
              {fa.majorOptional}
            </label>
            <input
              id="major"
              value={form.major}
              onChange={(event) => update('major', event.target.value)}
              maxLength={100}
              className="w-full rounded-lg border p-2"
            />
          </div>
          <div>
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
              className="w-full rounded-lg border p-2"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
          >
            {saving ? fa.loading : fa.save}
          </button>
        </form>
      </section>
    </main>
  );
}
