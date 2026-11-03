'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import fa from '../../locales/fa';
import { getSafeReturnTo } from '../../lib/safe-return-to';

type LoginForm = {
  identifier: string;
  password: string;
};

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (data: LoginForm) => {
    setLoading(true);
    setError(null);
    try {
      const validated = loginSchema.parse(data);
      const requestedReturnTo = getSafeReturnTo(
        new URLSearchParams(window.location.search).get('returnTo'),
        window.location.origin,
      );
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...validated,
          returnTo: requestedReturnTo,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(fa.loginFailed);
      }

      if (result.user) {
        router.push(
          getSafeReturnTo(result.returnTo, window.location.origin) ||
            requestedReturnTo ||
            '/search',
        );
      } else {
        setError(fa.loginFailed);
      }
    } catch (err) {
      setError(
        err instanceof z.ZodError
          ? err.issues[0]?.message || fa.loginFailed
          : fa.loginFailed,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto">
        <nav className="mb-8">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.backHome}
          </Link>
        </nav>

        <section className="space-y-6">
          <h1 className="text-3xl font-bold text-center">{fa.signIn}</h1>
          <p className="text-center text-muted-foreground">{fa.signInIntro}</p>
          {searchParams.get('passwordUpdated') === 'true' && (
            <p role="status" className="rounded border p-3">
              {fa.passwordUpdated}
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded border-s-4 border-red-700 bg-red-50 p-3 text-red-900"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1 block text-sm font-medium"
              >
                {fa.emailOrUsername}
              </label>
              <input
                id="login-identifier"
                {...register('identifier')}
                type="text"
                dir="ltr"
                autoComplete="username"
                aria-invalid={Boolean(errors.identifier)}
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1 block text-sm font-medium"
              >
                {fa.password}
              </label>
              <input
                id="login-password"
                {...register('password')}
                type="password"
                dir="ltr"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'login-password-error' : undefined
                }
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.password ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.password && (
                <p
                  id="login-password-error"
                  role="alert"
                  className="mt-1 text-xs text-red-700"
                >
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? fa.loading : fa.signIn}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            <Link
              href="/forgot-password"
              className="text-primary hover:underline"
            >
              {fa.forgotPassword}
            </Link>
          </p>

          <p className="text-center text-sm text-muted-foreground">
            {fa.noAccount}{' '}
            <Link href="/register" className="text-primary hover:underline">
              {fa.createOne}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
