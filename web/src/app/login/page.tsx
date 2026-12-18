'use client';
import { apiBase } from '../../lib/api-url';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Lock, AlertTriangle, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { parseApiError } from '@/lib/api-error';
import { getSafeReturnTo } from '@/lib/safe-return-to';
import {
  DEFAULT_PUBLIC_CONFIG,
  fetchPublicConfig,
  type PublicConfig,
} from '@/lib/public-config';
import fa from '@/locales/fa';

type LoginForm = {
  identifier: string;
  password: string;
};

const loginSchema = z.object({
  identifier: z
    .string({ required_error: fa.fieldRequired })
    .trim()
    .min(1, fa.fieldRequired),
  password: z
    .string({ required_error: fa.fieldRequired })
    .min(1, fa.fieldRequired),
});

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    clearErrors,
    formState: { errors },
  } = useForm<LoginForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicConfig>(DEFAULT_PUBLIC_CONFIG);

  useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((value) => {
      if (active) setConfig(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    setResendMessage(null);
    setResendError(null);
    setUnverifiedEmail(null);
    clearErrors();
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'identifier' || field === 'password') {
          setFieldError(field, { message: issue.message });
        }
      }
      setError(parsed.error.issues[0]?.message || fa.validationFailed);
      return;
    }
    setLoading(true);
    try {
      const validated = parsed.data;
      const requestedReturnTo = getSafeReturnTo(
        new URLSearchParams(window.location.search).get('returnTo'),
        window.location.origin,
      );
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...validated,
          returnTo: requestedReturnTo,
        }),
      });

      if (!response.ok) {
        const failure = await parseApiError(response, fa.loginFailed);
        if (failure.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(
            failure.email ||
              (validated.identifier.includes('@')
                ? validated.identifier
                : null),
          );
        }
        setError(failure.message);
        return;
      }

      const result = (await response.json()) as {
        user?: unknown;
        returnTo?: string;
      };
      if (result.user) {
        router.push(
          getSafeReturnTo(result.returnTo, window.location.origin) ||
            requestedReturnTo ||
            '/search',
        );
      } else {
        setError(fa.loginFailed);
      }
    } catch {
      setError(fa.loginFailed);
    } finally {
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/email-verification/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: unverifiedEmail }),
      });
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          fa.resendVerificationFailed,
        );
        setResendError(failure.message);
        return;
      }
      setResendMessage(fa.verificationResent);
    } catch {
      setResendError(fa.resendVerificationFailed);
    } finally {
      setResending(false);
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

          {searchParams.get('registered') === 'true' && (
            <Card className="p-4 border-green-200 bg-green-50">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
                <p className="text-sm text-green-900" role="status">
                  {fa.registeredSuccess}
                </p>
              </div>
            </Card>
          )}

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
              {unverifiedEmail && (
                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    onClick={resendVerification}
                    disabled={resending}
                    className="text-sm font-medium text-primary underline disabled:opacity-50"
                  >
                    {resending ? fa.resendingVerification : fa.resendVerification}
                  </button>
                  {resendMessage && (
                    <p role="status" className="text-sm text-green-800">
                      {resendMessage}
                    </p>
                  )}
                  {resendError && (
                    <p role="alert" className="text-sm text-red-800">
                      {resendError}
                    </p>
                  )}
                </div>
              )}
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

          {config.emailDeliveryConfigured && (
            <p className="text-center text-sm text-muted-foreground">
              <Link
                href="/forgot-password"
                className="text-primary hover:underline"
              >
                {fa.forgotPassword}
              </Link>
            </p>
          )}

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
