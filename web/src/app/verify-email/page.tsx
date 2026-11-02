'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

export default function VerifyEmailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const email = searchParams.get('email');
  const [status, setStatus] = useState<
    'idle' | 'verifying' | 'success' | 'error'
  >('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('No verification token provided');
      return;
    }

    const verify = async () => {
      setStatus('verifying');
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(
          `${apiUrl}/api/v1/email-verification/verify?token=${token}`,
          { method: 'POST' },
        );

        if (response.ok) {
          setStatus('success');
          setMessage('Email verified successfully! You can now sign in.');
        } else {
          const result = await response.json();
          setStatus('error');
          setMessage(result.error || 'Verification failed');
        }
      } catch (err) {
        setStatus('error');
        setMessage('Verification failed');
      }
    };

    verify();
  }, [token]);

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto flex flex-col items-center justify-center">
        <nav className="w-full mb-8">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            ← Back to Home
          </Link>
        </nav>

        <div className="text-center">
          {status === 'verifying' && (
            <div className="space-y-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-muted-foreground">Verifying your email...</p>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                <span className="text-green-600 font-bold text-2xl">✓</span>
              </div>
              <h1 className="text-2xl font-bold text-green-600">
                Email Verified!
              </h1>
              <p className="text-muted-foreground">{message}</p>
              <Link
                href="/login"
                className="mt-6 inline-block rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90"
              >
                Go to Sign In
              </Link>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                <span className="text-red-600 font-bold text-2xl">✕</span>
              </div>
              <h1 className="text-2xl font-bold text-red-600">
                Verification Failed
              </h1>
              <p className="text-muted-foreground">{message}</p>
              {email && (
                <p className="text-sm text-muted-foreground mt-2">
                  If the link expired, you can request a new verification email
                  after signing in.
                </p>
              )}
              <Link
                href="/login"
                className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90"
              >
                Go to Sign In
              </Link>
            </div>
          )}

          {status === 'idle' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold">Verify Email</h1>
              <p className="text-muted-foreground">
                Please check your inbox and click the verification link.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
