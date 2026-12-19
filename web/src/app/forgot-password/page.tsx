'use client';
import { apiBase } from '../../lib/api-url';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Mail, AlertTriangle, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import fa from '@/locales/fa';
import { fetchPublicConfig, type PublicConfig } from '@/lib/public-config';

const forgotSchema = z.object({
  email: z.string().email(fa.invalidEmail),
});

export default function ForgotPasswordPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [config, setConfig] = useState<PublicConfig | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((value) => {
      if (active) setConfig(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (data: { email: string }) => {
    setLoading(true);
    setError(null);
    try {
      const validated = forgotSchema.parse(data);
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/users/password-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: validated.email }),
      });

      if (!response.ok) {
        // Always show success to prevent email enumeration
        setSent(true);
        return;
      }
      setSent(true);
    } catch {
      setSent(true);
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

        <section className="space-y-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 mx-auto mb-4">
            <Mail className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-bold">{fa.resetPassword}</h1>
          <p className="text-muted-foreground">
            {config && !config.emailDeliveryConfigured
              ? fa.forgotPasswordUnavailableBody
              : sent
              ? fa.passwordResetRequested
              : 'اگر حساب با این ایمیل وجود داشته باشد، پیوند بازنشانی ارسال می‌شود.'}
          </p>

          {config && !config.emailDeliveryConfigured && (
            <Card className="p-6 space-y-4">
              <h2 className="font-semibold text-ink">
                {fa.forgotPasswordUnavailableTitle}
              </h2>
              <Button asChild>
                <a href={`mailto:${config.supportEmail}`}>
                  {fa.contactSupport}
                </a>
              </Button>
              <p className="text-sm text-muted-foreground">{fa.supportEmailLabel}</p>
              <a
                href={`mailto:${config.supportEmail}`}
                dir="ltr"
                className="block font-mono text-sm text-primary underline"
              >
                {config.supportEmail}
              </a>
            </Card>
          )}

          {config?.emailDeliveryConfigured && !sent && (
            <Card className="p-6">
              {error && (
                <Card className="p-4 border-red-200 bg-red-50 mb-4">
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
                  label={fa.email}
                  id="forgot-email"
                  {...register('email')}
                  type="email"
                  leftIcon={<Mail className="h-4 w-4 text-muted-foreground" />}
                  error={errors.email?.message}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-card bg-primary px-4 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {loading ? fa.loading : fa.requestPasswordReset}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </button>
              </form>
            </Card>
          )}

          <p className="text-center text-sm text-muted-foreground mt-6">
            {fa.alreadyHaveAccount}{' '}
            <Link href="/login" className="text-primary hover:underline">
              {fa.signIn}
            </Link>
          </p>

          <p className="text-center text-sm text-muted-foreground">
            <Link href="/register" className="text-primary hover:underline">
              {fa.registerFree}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
