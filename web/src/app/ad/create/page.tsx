'use client';
import { apiBase } from '../../../lib/api-url';

import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { containsProhibitedPublicText } from 'shared';
import { formatToman } from 'shared';
import UniversityPicker from '@/components/UniversityPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { parseApiError } from '@/lib/api-error';
import fa from '@/locales/fa';

type AdForm = {
  universityId: string;
  courseTitle: string;
  pricePerHourToman: number;
  deliveryMode: 'online' | 'in_person' | 'both';
  description?: string;
  topics?: string;
  city?: string;
  availabilityText?: string;
  level?: string;
};

const adSchema = z.object({
  universityId: z
    .string({
      required_error: fa.chooseUniversity,
      invalid_type_error: fa.chooseUniversity,
    })
    .uuid(fa.chooseUniversity),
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
    .number({
      required_error: fa.priceMustBePositive,
      invalid_type_error: fa.priceMustBePositive,
    })
    .int(fa.priceMustBePositive)
    .positive(fa.priceMustBePositive),
  deliveryMode: z.enum(['online', 'in_person', 'both']),
  description: z
    .string()
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    )
    .optional(),
  topics: z
    .string()
    .refine(
      (value) => !containsProhibitedPublicText(value),
      fa.publicTextBlocked,
    )
    .optional(),
  city: z.string().optional(),
  availabilityText: z.string().optional(),
  level: z.string().optional(),
}).superRefine((value, context) => {
  if (
    (value.deliveryMode === 'in_person' || value.deliveryMode === 'both') &&
    !value.city?.trim()
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['city'],
      message: fa.cityRequiredInPerson,
    });
  }
});

const deliveryModes: { value: 'online' | 'in_person' | 'both'; label: string }[] = [
  { value: 'online', label: fa.online },
  { value: 'in_person', label: fa.inPerson },
  { value: 'both', label: fa.either },
];

export default function CreateAdPage() {
  const [localDeliveryMode, setLocalDeliveryMode] = useState<'online' | 'in_person' | 'both'>('online');
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    clearErrors,
    formState: { errors },
  } = useForm<AdForm>({
    defaultValues: { deliveryMode: 'online' },
  });
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (data: AdForm) => {
    setSuccess(false);
    setError(null);
    clearErrors();
    const parsed = adSchema.safeParse({
      ...data,
      deliveryMode: localDeliveryMode,
      city: data.city?.trim() || undefined,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string') {
          setFieldError(field as keyof AdForm, { message: issue.message });
        }
      }
      setError(parsed.error.issues[0]?.message || fa.validationFailed);
      return;
    }
    const validated = parsed.data;
    try {
      const apiUrl = apiBase();
      const response = await fetch(`${apiUrl}/api/v1/ads`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          universityId: validated.universityId,
          courseTitle: validated.courseTitle,
          pricePerHour: validated.pricePerHourToman * 10,
          deliveryMode: validated.deliveryMode,
          description: validated.description,
          topics: validated.topics,
          city: validated.city,
          availabilityText: validated.availabilityText,
          level: validated.level,
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          window.location.assign(
            `/login?returnTo=${encodeURIComponent('/ad/create')}`,
          );
          return;
        }
        const failure = await parseApiError(response, fa.adCreateFailed);
        const formFields: Record<string, keyof AdForm> = {
          universityId: 'universityId',
          courseTitle: 'courseTitle',
          pricePerHour: 'pricePerHourToman',
          deliveryMode: 'deliveryMode',
          description: 'description',
          topics: 'topics',
          city: 'city',
          availabilityText: 'availabilityText',
          level: 'level',
        };
        for (const [apiField, message] of Object.entries(failure.fieldErrors)) {
          const formField = formFields[apiField];
          if (formField) setFieldError(formField, { message });
        }
        setError(failure.message);
        return;
      }

      setSuccess(true);
      reset();
    } catch {
      setError(fa.adCreateFailed);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-2xl">
        <nav className="mb-6">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            {fa.home}
          </Link>
        </nav>

        <section className="mb-8">
          <div className="flex items-center gap-2">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-primary font-bold">+</span>
            </div>
            <h1 className="text-2xl font-bold">{fa.postAd}</h1>
          </div>
          {error && (
            <Card className="p-4 border-red-200 bg-red-50">
              <div className="flex items-start gap-3">
                <span className="text-red-600 shrink-0">⚠</span>
                <p className="text-sm text-red-900" role="alert">
                  {error}
                </p>
              </div>
            </Card>
          )}
          {success && (
            <Card className="p-4 border-green-200 bg-green-50">
              <div className="flex items-start gap-3">
                <span className="text-green-600 shrink-0">✓</span>
                <p className="text-sm text-green-900">{fa.adCreated}</p>
              </div>
            </Card>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6"
            noValidate
          >
            <div className="space-y-4">
              <Controller
                name="universityId"
                control={control}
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
              {errors.universityId?.message && (
                <p className="text-xs text-coral-dark" role="alert">
                  {errors.universityId.message}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <Input
                label={fa.adTitle}
                id="courseTitle"
                {...register('courseTitle')}
                helper={fa.coursePlaceholder}
                error={errors.courseTitle?.message}
              />

              <div className="space-y-2">
                <label className="mb-1 block text-sm font-medium">
                  {fa.pricePerHour}
                </label>
                <div className="relative">
                  <Input
                    id="pricePerHourToman"
                    {...register('pricePerHourToman', {
                      valueAsNumber: true,
                    })}
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    className="pl-10"
                    error={errors.pricePerHourToman?.message}
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                    تومان
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {fa.savedAsRials}
                </p>
              </div>

              <div className="space-y-2">
                <label className="mb-1 block text-sm font-medium">
                  {fa.delivery}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {deliveryModes.map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => setLocalDeliveryMode(mode.value)}
                      className={`rounded-card border px-3 py-2 text-sm font-medium transition-colors ${
                        localDeliveryMode === mode.value
                          ? 'bg-primary border-primary text-primary-foreground'
                          : 'border-input bg-background text-muted-foreground hover:bg-accent hover:text-primary'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <input
                  type="hidden"
                  {...register('deliveryMode', { value: localDeliveryMode })}
                />
              </div>

              {(
                localDeliveryMode === 'in_person' ||
                localDeliveryMode === 'both'
              ) && (
                <Input
                  label="شهر"
                  id="city"
                  {...register('city')}
                  placeholder="مثلاً تهران"
                  error={errors.city?.message}
                />
              )}

              <Textarea
                label="توضیحات"
                id="description"
                {...register('description')}
                helper="حداکثر ۲۰۰۰ نویسه"
                error={errors.description?.message}
              />

              <Input
                label="موضوعات"
                id="topics"
                {...register('topics')}
                placeholder="مثلاً ریاضی،فیزیک،MATH-102"
                error={errors.topics?.message}
              />

              <Input
                label="ظرفیت زمانی"
                id="availabilityText"
                {...register('availabilityText')}
                placeholder="مثلاً جمععه‌ها و شنبه‌ها"
                error={errors.availabilityText?.message}
              />

              <Input
                label="سطح"
                id="level"
                {...register('level')}
                placeholder="مثلاً دانشگاهی"
                error={errors.level?.message}
              />
            </div>

            <div className="pt-6 border-t border-border">
              <Button type="submit" className="w-full">
                {fa.create}
              </Button>
              <p className="text-sm text-muted-foreground mt-4">
                {fa.commission}
              </p>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
