"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../../packages/shared/src");
describe('analytics metric definitions', () => {
    it('defines each proposed PRD metric exactly once', () => {
        const ids = src_1.analyticsMetrics.map((metric) => metric.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toEqual([
            'active_tutoring_ads',
            'ad_view_to_request_conversion',
            'paid_classes_rated',
            'successful_transactions',
            'ad_posting_time',
        ]);
    });
    it('blocks metrics requiring privacy-sensitive event linkage', () => {
        expect(src_1.analyticsMetrics
            .filter((metric) => metric.status === 'blocked')
            .map((metric) => metric.id)).toEqual(['ad_view_to_request_conversion', 'ad_posting_time']);
    });
});
describe('calculateRate', () => {
    it('calculates a ratio without applying implicit rounding', () => {
        expect((0, src_1.calculateRate)(1, 3)).toBeCloseTo(1 / 3);
    });
    it('returns null when the denominator has no observations', () => {
        expect((0, src_1.calculateRate)(0, 0)).toBeNull();
    });
    it.each([
        [-1, 5],
        [6, 5],
        [1.5, 5],
        [Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 1],
    ])('rejects invalid counts (%s / %s)', (numerator, denominator) => {
        expect(() => (0, src_1.calculateRate)(numerator, denominator)).toThrow(RangeError);
    });
});
//# sourceMappingURL=analytics-metrics.spec.js.map