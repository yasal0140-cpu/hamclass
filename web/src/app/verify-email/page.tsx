'use client';
import { apiBase } from '../../lib/api-url';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Mail, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

export default function VerifyEmailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const email = searchParams.get('email');
  const [status, setStatus] = useState<
    'idle' | 'verifying' | 'success' | 'error'
  >('idle');
  const [message, setMessage] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage(fa.verifyFailed);
      return;
    }

    const verify = async () => {
      setStatus('verifying');
      try {
        const apiUrl = apiBase();
        const response = await fetch(
          `${apiUrl}/api/v1/email-verification/verify?token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        );

        if (response.ok) {
          setStatus('success');
          setMessage(fa.emailVerified);
        } else {
          const failure = await parseApiError(response, fa.verifyFailed);
          setStatus('error');
          setMessage(failure.message);
        }
      } catch (err) {
        setStatus('error');
        setMessage(fa.verifyFailed);
      }
    };

    verify();
  }, [token]);

  const resend = async () => {
    if (!email) return;
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/email-verification/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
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

        <section className="space-y-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full mx-auto mb-4">
            {status === 'success' ? (
              <div className="h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
            ) : status === 'error' ? (
              <div className="h-16 w-16 items-center justify-center rounded-full bg-red-100">
                <AlertCircle className="h-8 w-8 text-red-600" />
              </div>
            ) : (
              <div className="h-16 w-16 items-center justify-center rounded-full bg-primary/10 animate-pulse">
                <Mail className="h-8 w-8 text-primary" />
              </div>
            )}
          </div>

          <div className="space-y-4">
            {status === 'verifying' && (
              <div className="flex flex-col items-center gap-2">
                <div className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-sm text-muted-foreground">
                  {fa.verifyingEmail}
                </p>
              </div>
            )}
            {status === 'success' && (
              <>
                <h1 className="text-2xl font-bold text-green-600">
                  {fa.emailVerified}
                </h1>
                <p className="text-muted-foreground">{message}</p>
              </>
            )}
            {status === 'error' && (
              <>
                <h1 className="text-2xl font-bold text-red-600">
                  {fa.verifyFailed}
                </h1>
                <p className="text-muted-foreground">{message}</p>
                {email && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={resend}
                      disabled={resending}
                      className="text-sm font-medium text-primary underline disabled:opacity-50"
                    >
                      {resending
                        ? fa.resendingVerification
                        : fa.resendVerification}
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
              </>
            )}
            {status === 'idle' && (
              <>
                <h1 className="text-2xl font-bold">{fa.verifyEmail}</h1>
                <p className="text-muted-foreground">{fa.verifyingEmail}</p>
              </>
            )}
          </div>

          <div className="space-y-3">
            <Button
              asChild
              className="w-full"
            >
              <Link href="/login">{fa.signIn}</Link>
            </Button>
            <Button variant="outline" asChild className="w-full">
              <Link href="/" className="flex items-center justify-center gap-2">
                {fa.backHome} <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
