import { z } from 'zod';
export declare const analyticsEventSchema: z.ZodDiscriminatedUnion<"name", [z.ZodObject<{
    name: z.ZodLiteral<"signup_started">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "signup_started";
    occurredAt: string;
}, {
    name: "signup_started";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"email_verified">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "email_verified";
    occurredAt: string;
}, {
    name: "email_verified";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"profile_completed">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "profile_completed";
    occurredAt: string;
}, {
    name: "profile_completed";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"ad_published">;
    deliveryMode: z.ZodOptional<z.ZodEnum<["online", "in_person", "both"]>>;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "ad_published";
    occurredAt: string;
    deliveryMode?: "online" | "in_person" | "both" | undefined;
}, {
    name: "ad_published";
    occurredAt: string;
    deliveryMode?: "online" | "in_person" | "both" | undefined;
}>, z.ZodObject<{
    name: z.ZodLiteral<"search_submitted">;
    queryLength: z.ZodOptional<z.ZodEnum<["1-3", "4-10", "11+"]>>;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "search_submitted";
    occurredAt: string;
    queryLength?: "1-3" | "4-10" | "11+" | undefined;
}, {
    name: "search_submitted";
    occurredAt: string;
    queryLength?: "1-3" | "4-10" | "11+" | undefined;
}>, z.ZodObject<{
    name: z.ZodLiteral<"search_results_viewed">;
    resultCount: z.ZodEnum<["0", "1-5", "6-20", "21+"]>;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "search_results_viewed";
    occurredAt: string;
    resultCount: "0" | "1-5" | "6-20" | "21+";
}, {
    name: "search_results_viewed";
    occurredAt: string;
    resultCount: "0" | "1-5" | "6-20" | "21+";
}>, z.ZodObject<{
    name: z.ZodLiteral<"ad_viewed">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "ad_viewed";
    occurredAt: string;
}, {
    name: "ad_viewed";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"booking_requested">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "booking_requested";
    occurredAt: string;
}, {
    name: "booking_requested";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"booking_accepted">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "booking_accepted";
    occurredAt: string;
}, {
    name: "booking_accepted";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"payment_verified">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "payment_verified";
    occurredAt: string;
}, {
    name: "payment_verified";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"booking_released">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "booking_released";
    occurredAt: string;
}, {
    name: "booking_released";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"review_submitted">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "review_submitted";
    occurredAt: string;
}, {
    name: "review_submitted";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"resource_listing_published">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "resource_listing_published";
    occurredAt: string;
}, {
    name: "resource_listing_published";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"resource_payment_verified">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "resource_payment_verified";
    occurredAt: string;
}, {
    name: "resource_payment_verified";
    occurredAt: string;
}>, z.ZodObject<{
    name: z.ZodLiteral<"resource_delivered">;
    occurredAt: z.ZodEffects<z.ZodString, string, string>;
}, "strict", z.ZodTypeAny, {
    name: "resource_delivered";
    occurredAt: string;
}, {
    name: "resource_delivered";
    occurredAt: string;
}>]>;
export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
/** Ordered, privacy-reviewed funnel stages shown in the admin console. */
export declare const analyticsFunnelStages: readonly ["signup_started", "email_verified", "profile_completed", "ad_published", "search_submitted", "search_results_viewed", "ad_viewed", "booking_requested", "booking_accepted", "payment_verified", "booking_released", "review_submitted", "resource_listing_published", "resource_payment_verified", "resource_delivered"];
export declare function parseAnalyticsEvent(value: unknown): AnalyticsEvent;
