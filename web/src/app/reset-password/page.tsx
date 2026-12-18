'use client';
import { apiBase } from '../../lib/api-url';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { parseApiError } from '../../lib/api-error';
import fa from '../../locales/fa';

type ResetForm = { password: string; confirmPassword: string };

const resetSchema = z
  .object({
    password: z
      .string()
      .min(12, fa.passwordTooShort)
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
        fa.passwordTooShort,
      ),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: fa.passwordMismatch ?? fa.passwordResetFailed,
  });

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const { register, handleSubmit } = useForm<ResetForm>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (data: ResetForm) => {
    setLoading(true);
    setError(null);
    try {
      const validated = resetSchema.parse(data);
      const apiUrl = apiBase();
      const response = await fetch(
        `${apiUrl}/api/v1/users/password-reset/confirm`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, password: validated.password }),
        },
      );
      if (!response.ok) {
        const failure = await parseApiError(response, fa.passwordResetFailed);
        throw new Error(failure.message);
      }
      router.push('/login?passwordUpdated=true');
    } catch (requestError: unknown) {
      setError(
        requestError instanceof z.ZodError
          ? requestError.issues[0]?.message || fa.passwordResetFailed
          : requestError instanceof Error
            ? requestError.message
            : fa.passwordResetFailed,
      );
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
        <h1 className="text-2xl font-bold">{fa.resetPassword}</h1>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <label htmlFor="reset-password" className="block text-sm font-medium">
            {fa.password}
          </label>
          <input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            dir="ltr"
            required
            {...register('password')}
            className="w-full rounded-lg border p-2"
          />
          <label
            htmlFor="confirm-password"
            className="block text-sm font-medium"
          >
            {fa.confirmPassword}
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            dir="ltr"
            required
            {...register('confirmPassword')}
            className="w-full rounded-lg border p-2"
          />
          <button
            type="submit"
            disabled={loading || !token}
            className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
          >
            {loading ? fa.loading : fa.resetPassword}
          </button>
        </form>
      </section>
    </main>
  );
}
