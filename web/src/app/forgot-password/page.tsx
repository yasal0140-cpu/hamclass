'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import fa from '../../locales/fa';

type RequestForm = { email: string };

export default function ForgotPasswordPage() {
  const { register, handleSubmit } = useForm<RequestForm>();
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (data: RequestForm) => {
    setLoading(true);
    setError(false);
    try {
      const email = z.string().email().parse(data.email.trim());
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/users/password-reset`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error(fa.passwordResetFailed);
      setSubmitted(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <section className="mx-auto max-w-md space-y-5">
        <Link href="/login" className="text-primary hover:underline">
          {fa.signIn}
        </Link>
        <h1 className="text-2xl font-bold">{fa.forgotPassword}</h1>
        {error && (
          <p role="alert" className="text-red-700">
            {fa.passwordResetFailed}
          </p>
        )}
        {submitted && (
          <p role="status" className="rounded border p-3">
            {fa.passwordResetRequested}
          </p>
        )}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <label htmlFor="reset-email" className="block text-sm font-medium">
            {fa.email}
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            dir="ltr"
            required
            {...register('email')}
            className="w-full rounded-lg border p-2"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
          >
            {loading ? fa.loading : fa.requestPasswordReset}
          </button>
        </form>
        <p className="text-sm text-muted-foreground">
          {fa.passwordResetLinkHelp}
        </p>
      </section>
    </main>
  );
}
