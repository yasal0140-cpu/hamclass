'use client';
import { apiBase } from '../../lib/api-url';

import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Mail, User, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { containsProhibitedPublicText } from 'shared';
import UniversityPicker from '@/components/UniversityPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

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
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: fa.acceptTermsRequired }),
  }),
  privacyAccepted: z.literal(true, {
    errorMap: () => ({ message: fa.acceptPrivacyRequired }),
  }),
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
    setError: setFieldError,
    formState: { errors },
  } = useForm<RegistrationForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (data: RegistrationForm) => {
    setLoading(true);
    setError(null);
    try {
      const validated = registerSchema.parse(data);
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validated,
          universityId: validated.universityId || undefined,
        }),
      });

      if (!response.ok) {
        const failure = await parseApiError(response, fa.registrationFailed);
        const formFields = [
          'name',
          'email',
          'username',
          'password',
          'universityId',
          'major',
          'biography',
        ] as const;
        for (const field of formFields) {
          const message = failure.fieldErrors[field];
          if (message) setFieldError(field, { message });
        }
        for (const field of [
          'adultConfirmed',
          'termsAccepted',
          'privacyAccepted',
        ] as const) {
          const message = failure.fieldErrors[field];
          if (message) setFieldError(field, { message });
        }
        setError(failure.message);
        return;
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
              <CheckCircle2 className="h-7 w-7 text-primary" />
            </div>
            <h1 className="text-3xl font-bold text-center">{fa.createAccount}</h1>
            <p className="text-center text-muted-foreground">{fa.homeIntro}</p>
          </div>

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
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={fa.fullName}
                id="register-name"
                {...register('name', {
                  required: fa.fullName,
                  minLength: { value: 2, message: fa.nameTooShort },
                })}
                type="text"
                leftIcon={<User className="h-4 w-4 text-muted-foreground" />}
                error={errors.name?.message}
              />
              <Input
                label={fa.email}
                id="register-email"
                {...register('email', {
                  required: fa.invalidEmail,
                })}
                type="email"
                leftIcon={<Mail className="h-4 w-4 text-muted-foreground" />}
                error={errors.email?.message}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={fa.username}
                id="register-username"
                {...register('username', {
                  required: fa.usernameTooShort,
                  minLength: { value: 3, message: fa.usernameTooShort },
                })}
                type="text"
                error={errors.username?.message}
              />
              <Input
                label={fa.password}
                id="register-password"
                {...register('password', {
                  required: fa.passwordTooShort,
                  minLength: { value: 12, message: fa.passwordTooShort },
                })}
                type="password"
                leftIcon={<Lock className="h-4 w-4 text-muted-foreground" />}
                error={errors.password?.message}
              />
            </div>

            <div className="flex items-start gap-2 text-sm">
              <input
                {...register('termsAccepted', { required: true })}
                type="checkbox"
                className="mt-1 shrink-0"
              />
              <span className="leading-relaxed">
                {fa.acceptTerms}{' '}
                <Link className="text-primary underline" href="/policies">
                  {fa.termsTitle}
                </Link>
              </span>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <input
                {...register('privacyAccepted', { required: true })}
                type="checkbox"
                className="mt-1 shrink-0"
              />
              <span className="leading-relaxed">
                {fa.acceptPrivacy}{' '}
                <Link className="text-primary underline" href="/policies">
                  {fa.privacyTitle}
                </Link>
              </span>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <input
                {...register('adultConfirmed', {
                  required: fa.confirmAdult,
                })}
                type="checkbox"
                className="mt-1 shrink-0"
              />
              <span className="leading-relaxed">
                {fa.confirmAdult}{' '}
                <Link className="text-primary underline" href="/policies">
                  {fa.readProjectGuide}
                </Link>
              </span>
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

            <Input
              label={fa.majorOptional}
              id="register-major"
              {...register('major', {
                validate: (value) =>
                  !value ||
                  !containsProhibitedPublicText(value) ||
                  fa.publicTextBlocked,
              })}
              type="text"
              error={errors.major?.message}
            />

            <div className="space-y-2">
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
                className={`w-full rounded-card border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${errors.biography ? 'border-destructive' : ''}`}
              />
              {errors.biography && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.biography.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-card bg-primary px-4 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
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
