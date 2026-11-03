'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { containsProhibitedPublicText } from 'shared';
import UniversityPicker from '../../components/UniversityPicker';
import fa from '../../locales/fa';

type RegistrationForm = {
  name: string;
  email: string;
  username: string;
  password: string;
  adultConfirmed: boolean;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  universityId?: string;
  major?: string;
  biography?: string;
};

const registerSchema = z.object({
  name: z
    .string()
    .min(2, fa.nameTooShort)
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    ),
  email: z.string().email(fa.invalidEmail),
  username: z.string().min(3, fa.usernameTooShort),
  password: z
    .string()
    .min(12, fa.passwordTooShort)
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
      fa.passwordTooShort,
    ),
  adultConfirmed: z.literal(true, {
    errorMap: () => ({ message: fa.confirmAdult }),
  }),
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  universityId: z.string().uuid().optional().or(z.literal('')),
  major: z
    .string()
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    )
    .optional(),
  biography: z
    .string()
    .max(500, fa.biographyTooLong)
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    )
    .optional(),
});

export default function RegisterPage() {
  const router = useRouter();
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegistrationForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

      const onSubmit = async (data: RegistrationForm) => {
    setLoading(true);
    setError(null);
    try {
      const validated = registerSchema.parse(data);
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validated,
          universityId: validated.universityId || undefined,
        }),
      });

      if (!response.ok) {
        let serverMessage = fa.registrationFailed;
        try {
          const body = await response.json();
          if (typeof body.message === 'string') {
            serverMessage = body.message;
          } else if (Array.isArray(body.message)) {
            serverMessage = body.message.join(' ');
          }
        } catch {
          // Ignore JSON parse errors; use generic message.
        }
        throw new Error(serverMessage);
      }

      router.push('/verify-email?email=' + encodeURIComponent(data.email));
    } catch (err) {
      setError(
        err instanceof z.ZodError
          ? err.issues[0]?.message || fa.registrationFailed
          : err instanceof Error
          ? err.message
          : fa.registrationFailed,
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
          <h1 className="text-3xl font-bold text-center">{fa.createAccount}</h1>
          <p className="text-center text-muted-foreground">{fa.homeIntro}</p>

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
                htmlFor="register-name"
                className="mb-1 block text-sm font-medium"
              >
                {fa.fullName}
              </label>
              <input
                id="register-name"
                {...register('name', {
                  required: fa.fullName,
                  minLength: { value: 2, message: fa.nameTooShort },
                  validate: (value) =>
                    !containsProhibitedPublicText(value) ||
                    fa.publicTextBlocked,
                })}
                type="text"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={
                  errors.name ? 'register-name-error' : undefined
                }
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.name ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.name && (
                <p
                  id="register-name-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="mb-1 block text-sm font-medium"
              >
                {fa.email}
              </label>
              <input
                id="register-email"
                {...register('email', {
                  required: fa.invalidEmail,
                  validate: (value) =>
                    z.string().email().safeParse(value).success ||
                    fa.invalidEmail,
                })}
                type="email"
                dir="ltr"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? 'register-email-error' : undefined
                }
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.email ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.email && (
                <p
                  id="register-email-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-username"
                className="mb-1 block text-sm font-medium"
              >
                {fa.username}
              </label>
              <input
                id="register-username"
                {...register('username', {
                  required: fa.usernameTooShort,
                  minLength: { value: 3, message: fa.usernameTooShort },
                })}
                type="text"
                aria-invalid={Boolean(errors.username)}
                aria-describedby={
                  errors.username ? 'register-username-error' : undefined
                }
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.username ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.username && (
                <p
                  id="register-username-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="mb-1 block text-sm font-medium"
              >
                {fa.password}
              </label>
              <input
                id="register-password"
                {...register('password', {
                  required: fa.passwordTooShort,
                  minLength: { value: 12, message: fa.passwordTooShort },
                })}
                type="password"
                autoComplete="new-password"
                placeholder="••••••••"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'register-password-error' : undefined
                }
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.password ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.password && (
                <p
                  id="register-password-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.password.message}
                </p>
              )}
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input
                {...register('termsAccepted', { required: true })}
                type="checkbox"
                className="mt-1"
              />
              <span>
                {fa.acceptTerms}{' '}
                <Link className="text-primary underline" href="/policies">
                  {fa.termsTitle}
                </Link>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                {...register('privacyAccepted', { required: true })}
                type="checkbox"
                className="mt-1"
              />
              <span>
                {fa.acceptPrivacy}{' '}
                <Link className="text-primary underline" href="/policies">
                  {fa.privacyTitle}
                </Link>
              </span>
            </label>

            <div>
              <label className="flex items-start gap-2 text-sm">
                <input
                  {...register('adultConfirmed', {
                    required: fa.confirmAdult,
                  })}
                  type="checkbox"
                  aria-invalid={Boolean(errors.adultConfirmed)}
                  aria-describedby={
                    errors.adultConfirmed
                      ? 'register-adult-confirmed-error'
                      : undefined
                  }
                  className="mt-1"
                />
                <span>
                  {fa.confirmAdult}{' '}
                  <Link className="text-primary underline" href="/policies">
                    {fa.readProjectGuide}
                  </Link>
                </span>
              </label>
              {errors.adultConfirmed && (
                <p
                  id="register-adult-confirmed-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.adultConfirmed.message}
                </p>
              )}
            </div>

            <div>
              <Controller
                name="universityId"
                control={control}
                render={({ field }) => (
                  <UniversityPicker
                    id="universityId"
                    label={fa.universityOptional}
                    value={field.value || ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>

            <div>
              <label
                htmlFor="register-major"
                className="mb-1 block text-sm font-medium"
              >
                {fa.majorOptional}
              </label>
              <input
                id="register-major"
                {...register('major', {
                  validate: (value) =>
                    !value ||
                    !containsProhibitedPublicText(value) ||
                    fa.publicTextBlocked,
                })}
                type="text"
                aria-invalid={Boolean(errors.major)}
                aria-describedby={
                  errors.major ? 'register-major-error' : undefined
                }
                className="w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary border-border"
              />
              {errors.major && (
                <p
                  id="register-major-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.major.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-biography"
                className="mb-1 block text-sm font-medium"
              >
                {fa.bioOptional}
              </label>
              <textarea
                id="register-biography"
                {...register('biography', {
                  maxLength: { value: 500, message: fa.biographyTooLong },
                  validate: (value) =>
                    !value ||
                    !containsProhibitedPublicText(value) ||
                    fa.publicTextBlocked,
                })}
                rows={3}
                aria-invalid={Boolean(errors.biography)}
                aria-describedby={
                  errors.biography ? 'register-biography-error' : undefined
                }
                className="w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary border-border"
              />
              {errors.biography && (
                <p
                  id="register-biography-error"
                  className="mt-1 text-xs text-red-700"
                  role="alert"
                >
                  {errors.biography.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? fa.loading : fa.createAccount}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            {fa.alreadyHaveAccount}{' '}
            <Link href="/login" className="text-primary hover:underline">
              {fa.signIn}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
