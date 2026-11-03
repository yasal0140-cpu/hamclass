"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const safe_return_to_1 = require("./safe-return-to");
describe('getSafeReturnTo', () => {
    it('keeps a safe local path with query and fragment', () => {
        expect((0, safe_return_to_1.getSafeReturnTo)('/bookings?ad=123#details', 'https://course.test')).toBe('/bookings?ad=123#details');
    });
    it.each([
        'https://attacker.test/path',
        '//attacker.test/path',
        '/\\attacker.test',
        'javascript:alert(1)',
        '/path\nheader',
        '',
        null,
        undefined,
    ])('rejects unsafe return targets: %s', (value) => {
        expect((0, safe_return_to_1.getSafeReturnTo)(value, 'https://course.test')).toBeNull();
    });
});
//# sourceMappingURL=safe-return-to.spec.js.map