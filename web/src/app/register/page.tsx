'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import UniversityPicker from '../../components/UniversityPicker';

type RegistrationForm = {
  name: string;
  email: string;
  username: string;
  password: string;
  adultConfirmed: boolean;
  universityId?: string;
  major?: string;
  biography?: string;
};

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  username: z.string().min(3, 'Username must be at least 3 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  adultConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm that you are at least 18' }),
  }),
  universityId: z.string().uuid().optional().or(z.literal('')),
  major: z.string().optional(),
  biography: z
    .string()
    .max(500, 'Biography must be under 500 characters')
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

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Registration failed');
      }

      router.push('/verify-email?email=' + encodeURIComponent(data.email));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto">
        <nav className="mb-8">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            ← Back to Home
          </Link>
        </nav>

        <section className="space-y-6">
          <h1 className="text-3xl font-bold text-center">Create Account</h1>
          <p className="text-center text-muted-foreground">
            Join the tutoring platform at University of Tehran
          </p>

          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Full Name
              </label>
              <input
                {...register('name')}
                type="text"
                placeholder="Ali Rezaei"
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.name ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.name && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input
                {...register('email')}
                type="email"
                placeholder="you@ut.ac.ir"
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.email ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.email && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Username</label>
              <input
                {...register('username')}
                type="text"
                placeholder="ali_math"
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.username ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.username && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Password</label>
              <input
                {...register('password')}
                type="password"
                placeholder="••••••••"
                className={`w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary ${
                  errors.password ? 'border-red-500' : 'border-border'
                }`}
              />
              {errors.password && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="flex items-start gap-2 text-sm">
                <input
                  {...register('adultConfirmed')}
                  type="checkbox"
                  className="mt-1"
                />
                <span>
                  I confirm that I am at least 18 years old.{' '}
                  <Link className="text-primary underline" href="/policies">
                    Read the course project policies
                  </Link>
                </span>
              </label>
              {errors.adultConfirmed && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.adultConfirmed.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                University
              </label>
              <Controller
                name="universityId"
                control={control}
                render={({ field }) => (
                  <UniversityPicker
                    id="universityId"
                    label="University (optional)"
                    value={field.value || ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Major (optional)
              </label>
              <input
                {...register('major')}
                type="text"
                placeholder="Computer Science"
                className="w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary border-border"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Biography (optional, max 500 chars)
              </label>
              <textarea
                {...register('biography')}
                rows={3}
                placeholder="Tell us about yourself..."
                className="w-full rounded-lg border p-2 focus:ring-2 focus:ring-primary border-border"
              />
              {errors.biography && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.biography.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
