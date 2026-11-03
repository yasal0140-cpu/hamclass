"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const identity_1 = require("./identity");
describe('identity normalization', () => {
    it('normalizes email case and surrounding whitespace', () => {
        expect((0, identity_1.normalizeEmail)('  Student@Example.COM ')).toBe('student@example.com');
    });
    it('normalizes Persian letters and Arabic/Persian digits in usernames', () => {
        expect((0, identity_1.normalizeUsername)('  ROOT ')).toBe('root');
        expect((0, identity_1.normalizeUsername)('علي۱۲۳')).toBe('علی123');
        expect((0, identity_1.isProtectedUsername)('ADMIN')).toBe(true);
    });
    it('requires a long password with varied character classes', () => {
        expect((0, identity_1.isStrongPassword)('StrongPassword123!')).toBe(true);
        expect((0, identity_1.isStrongPassword)('password123')).toBe(false);
    });
});
//# sourceMappingURL=identity.spec.js.map