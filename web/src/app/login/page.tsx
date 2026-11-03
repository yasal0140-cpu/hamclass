'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Lock, AlertTriangle, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { getSafeReturnTo } from '@/lib/safe-return-to';
import fa from '@/locales/fa';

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
          : err instanceof Error
          ? err.message
          : fa.loginFailed,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="max-w-md mx-auto">
        <nav className="mb-8">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.backHome}
          </Link>
        </nav>

        <section className="space-y-6">
          <div className="text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 mx-auto mb-4">
              <Lock className="h-7 w-7 text-primary" />
            </div>
            <h1 className="text-3xl font-bold text-center">{fa.signIn}</h1>
            <p className="text-center text-muted-foreground">{fa.signInIntro}</p>
          </div>

          {searchParams.get('passwordUpdated') === 'true' && (
            <Card className="p-4 border-green-200 bg-green-50">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
                <p className="text-sm text-green-900">{fa.passwordUpdated}</p>
              </div>
            </Card>
          )}

          {error && (
            <Card className="p-4 border-red-200 bg-red-50">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <p className="text-sm text-red-900" role="alert">
                  {error}
                </p>
              </div>
            </Card>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label={fa.emailOrUsername}
              id="login-identifier"
              {...register('identifier')}
              type="text"
              leftIcon={<Mail className="h-4 w-4 text-muted-foreground" />}
              error={errors.identifier?.message}
            />
            <Input
              label={fa.password}
              id="login-password"
              {...register('password')}
              type="password"
              leftIcon={<Lock className="h-4 w-4 text-muted-foreground" />}
              error={errors.password?.message}
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-card bg-primary px-4 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {loading ? fa.loading : fa.signIn}
              <ChevronRight className="ml-2 h-4 w-4" />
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
