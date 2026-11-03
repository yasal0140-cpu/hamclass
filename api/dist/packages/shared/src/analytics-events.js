"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsEventSchema = void 0;
exports.parseAnalyticsEvent = parseAnalyticsEvent;
const zod_1 = require("zod");
const utcTimestamp = zod_1.z
    .string()
    .datetime({ offset: false })
    .refine((value) => value.endsWith('Z'), 'Timestamp must be UTC');
const eventBase = {
    occurredAt: utcTimestamp,
};
const deliveryMode = zod_1.z.enum(['online', 'in_person', 'both']);
const resultCountBucket = zod_1.z.enum(['0', '1-5', '6-20', '21+']);
const queryLengthBucket = zod_1.z.enum(['1-3', '4-10', '11+']);
exports.analyticsEventSchema = zod_1.z.discriminatedUnion('name', [
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('signup_started') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('email_verified') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('profile_completed') }).strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('ad_published'),
        deliveryMode: deliveryMode.optional(),
    })
        .strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('search_submitted'),
        queryLength: queryLengthBucket.optional(),
    })
        .strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('search_results_viewed'),
        resultCount: resultCountBucket,
    })
        .strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('ad_viewed') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('booking_requested') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('booking_accepted') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('payment_verified') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('booking_released') }).strict(),
    zod_1.z.object({ ...eventBase, name: zod_1.z.literal('review_submitted') }).strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('resource_listing_published'),
    })
        .strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('resource_payment_verified'),
    })
        .strict(),
    zod_1.z
        .object({
        ...eventBase,
        name: zod_1.z.literal('resource_delivered'),
    })
        .strict(),
]);
function parseAnalyticsEvent(value) {
    return exports.analyticsEventSchema.parse(value);
}
//# sourceMappingURL=analytics-events.js.map