import { z } from 'zod';

const utcTimestamp = z
  .string()
  .datetime({ offset: false })
  .refine((value) => value.endsWith('Z'), 'Timestamp must be UTC');

const eventBase = {
  occurredAt: utcTimestamp,
};

const deliveryMode = z.enum(['online', 'in_person', 'both']);
const resultCountBucket = z.enum(['0', '1-5', '6-20', '21+']);
const queryLengthBucket = z.enum(['1-3', '4-10', '11+']);

export const analyticsEventSchema = z.discriminatedUnion('name', [
  z.object({ ...eventBase, name: z.literal('signup_started') }).strict(),
  z.object({ ...eventBase, name: z.literal('email_verified') }).strict(),
  z.object({ ...eventBase, name: z.literal('profile_completed') }).strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('ad_published'),
      deliveryMode: deliveryMode.optional(),
    })
    .strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('search_submitted'),
      queryLength: queryLengthBucket.optional(),
    })
    .strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('search_results_viewed'),
      resultCount: resultCountBucket,
    })
    .strict(),
  z.object({ ...eventBase, name: z.literal('ad_viewed') }).strict(),
  z.object({ ...eventBase, name: z.literal('booking_requested') }).strict(),
  z.object({ ...eventBase, name: z.literal('booking_accepted') }).strict(),
  z.object({ ...eventBase, name: z.literal('payment_verified') }).strict(),
  z.object({ ...eventBase, name: z.literal('booking_released') }).strict(),
  z.object({ ...eventBase, name: z.literal('review_submitted') }).strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('resource_listing_published'),
    })
    .strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('resource_payment_verified'),
    })
    .strict(),
  z
    .object({
      ...eventBase,
      name: z.literal('resource_delivered'),
    })
    .strict(),
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;

/** Ordered, privacy-reviewed funnel stages shown in the admin console. */
export const analyticsFunnelStages = [
  'signup_started',
  'email_verified',
  'profile_completed',
  'ad_published',
  'search_submitted',
  'search_results_viewed',
  'ad_viewed',
  'booking_requested',
  'booking_accepted',
  'payment_verified',
  'booking_released',
  'review_submitted',
  'resource_listing_published',
  'resource_payment_verified',
  'resource_delivered',
] as const satisfies readonly AnalyticsEvent['name'][];

export function parseAnalyticsEvent(value: unknown): AnalyticsEvent {
  return analyticsEventSchema.parse(value);
}
