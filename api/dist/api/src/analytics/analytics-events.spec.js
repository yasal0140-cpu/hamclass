"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../../packages/shared/src");
describe('shared analytics event schema', () => {
    const timestamp = '2026-11-01T10:00:00.000Z';
    it('accepts a known event and bounded dimensions', () => {
        expect((0, src_1.parseAnalyticsEvent)({
            name: 'ad_published',
            occurredAt: timestamp,
            deliveryMode: 'online',
        })).toEqual({
            name: 'ad_published',
            occurredAt: timestamp,
            deliveryMode: 'online',
        });
    });
    it('requires UTC instants', () => {
        expect(() => (0, src_1.parseAnalyticsEvent)({
            name: 'ad_viewed',
            occurredAt: '2026-11-01T13:30:00+03:30',
        })).toThrow();
    });
    it.each([
        { email: 'person@example.com' },
        { password: 'secret' },
        { token: 'credential' },
        { sessionLink: 'https://example.test/meeting' },
        { query: 'free-form search phrase' },
        { userId: 'private-account-id' },
        { paymentAmount: 120000 },
    ])('rejects unapproved or sensitive fields: %o', (sensitiveFields) => {
        expect(() => (0, src_1.parseAnalyticsEvent)({
            name: 'ad_viewed',
            occurredAt: timestamp,
            ...sensitiveFields,
        })).toThrow();
    });
    it('rejects unknown event names and out-of-range dimensions', () => {
        expect(() => (0, src_1.parseAnalyticsEvent)({ name: 'user_deleted', occurredAt: timestamp })).toThrow();
        expect(() => (0, src_1.parseAnalyticsEvent)({
            name: 'search_results_viewed',
            occurredAt: timestamp,
            resultCount: 'many',
        })).toThrow();
    });
});
//# sourceMappingURL=analytics-events.spec.js.map