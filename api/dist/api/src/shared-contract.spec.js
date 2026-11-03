"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../packages/shared/src");
describe('shared course-project utilities', () => {
    it('calculates integer-rial commission with deterministic half-up rounding', () => {
        expect((0, src_1.calculateClassAmounts)(1_000_000)).toEqual({
            grossRials: 1_000_000,
            commissionRials: 120_000,
            tutorShareRials: 880_000,
        });
        expect((0, src_1.calculateClassAmounts)(5).commissionRials).toBe(1);
        expect(() => (0, src_1.calculateClassAmounts)(-1)).toThrow(RangeError);
    });
    it('converts rials to toman and formats instants in Tehran time', () => {
        expect((0, src_1.rialsToToman)(12_340)).toBe(1_234);
        expect(() => (0, src_1.rialsToToman)(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
        expect((0, src_1.parseUtcInstant)('2026-01-01T00:00:00.000Z').toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(() => (0, src_1.parseUtcInstant)('2026-01-01T03:30:00+03:30')).toThrow(RangeError);
        expect((0, src_1.formatTehranTime)(new Date('2026-01-01T00:00:00.000Z'))).toContain('۳:۳۰');
    });
    it('shares Persian normalization and permission names', () => {
        expect((0, src_1.normalizeUniversityName)('دانشگاه‌ كاشان ١٢۳')).toBe('دانشگاه کاشان 123');
        expect(src_1.permissionNames.admin.moderateContent).toBe('admin:moderate-content');
    });
});
//# sourceMappingURL=shared-contract.spec.js.map