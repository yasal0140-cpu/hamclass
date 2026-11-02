'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { containsProhibitedPublicText } from 'shared';
import UniversityPicker from '../../../components/UniversityPicker';
import fa from '../../../locales/fa';

type AdForm = {
  universityId: string;
  courseTitle: string;
  pricePerHourToman: number;
  deliveryMode: 'online' | 'in_person' | 'both';
};

const adSchema = z.object({
  universityId: z.string().uuid(fa.chooseUniversity),
  courseTitle: z
    .string()
    .trim()
    .min(2, fa.adTitleTooShort)
    .max(255, fa.adTitleTooLong)
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    ),
  pricePerHourToman: z
    .number()
    .int(fa.priceMustBePositive)
    .positive(fa.priceMustBePositive),
  deliveryMode: z.enum(['online', 'in_person', 'both']),
});

export default function CreateAdPage() {
  const { control, register, handleSubmit, reset } = useForm<AdForm>({
    defaultValues: { deliveryMode: 'online' },
  });
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (data: AdForm) => {
    setSuccess(false);
    setError(null);
    try {
      const validated = adSchema.parse(data);
      const token = localStorage.getItem('token');
      if (!token) {
        window.location.assign(
          `/login?returnTo=${encodeURIComponent('/ad/create')}`,
        );
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/ads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          universityId: validated.universityId,
          courseTitle: validated.courseTitle,
          pricePerHour: validated.pricePerHourToman * 10,
          deliveryMode: validated.deliveryMode,
        }),
      });

      if (!response.ok) {
        throw new Error(fa.adCreateFailed);
      }

      setSuccess(true);
      reset();
    } catch (submitError) {
      setError(
        submitError instanceof z.ZodError
          ? submitError.issues[0]?.message || fa.submitError
          : fa.adCreateFailed,
      );
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-2xl">
        <nav className="mb-6">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.home}
          </Link>
        </nav>

        <section className="mb-8">
          <h1 className="mb-4 text-2xl font-bold">{fa.postAd}</h1>
          {error && (
            <p
              role="alert"
              className="mb-4 rounded bg-red-100 p-3 text-red-700"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="mb-4 rounded bg-green-100 p-3 text-green-700"
            >
              {fa.adCreated}
            </p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Controller
              name="universityId"
              control={control}
              rules={{ required: true }}
              render={({ field }) => (
                <UniversityPicker
                  id="universityId"
                  label={fa.university}
                  value={field.value || ''}
                  onChange={field.onChange}
                  required
                />
              )}
            />

            <div>
              <label
                htmlFor="courseTitle"
                className="mb-1 block text-sm font-medium"
              >
                {fa.course}
              </label>
              <input
                id="courseTitle"
                {...register('courseTitle', { required: true })}
                required
                minLength={2}
                maxLength={255}
                className="w-full rounded-lg border border-border p-2"
              />
            </div>

            <div>
              <label
                htmlFor="pricePerHourToman"
                className="mb-1 block text-sm font-medium"
              >
                {fa.pricePerHour}
              </label>
              <input
                id="pricePerHourToman"
                {...register('pricePerHourToman', {
                  required: true,
                  valueAsNumber: true,
                })}
                type="number"
                min="1"
                step="1"
                required
                className="w-full rounded-lg border border-border p-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {fa.savedAsRials}
              </p>
            </div>

            <div>
              <label
                htmlFor="deliveryMode"
                className="mb-1 block text-sm font-medium"
              >
                {fa.delivery}
              </label>
              <select
                id="deliveryMode"
                {...register('deliveryMode', { required: true })}
                className="w-full rounded-lg border border-border p-2"
              >
                <option value="online">{fa.online}</option>
                <option value="in_person">{fa.inPerson}</option>
                <option value="both">{fa.either}</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground"
            >
              {fa.create}
            </button>
            <p className="text-sm text-muted-foreground">{fa.commission}</p>
            <p className="text-sm text-muted-foreground">{fa.materialRights}</p>
            <p className="text-sm text-muted-foreground">
              {fa.publicTextBlocked}
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}
