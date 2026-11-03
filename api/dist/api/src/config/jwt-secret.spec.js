"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const jwt_secret_1 = require("./jwt-secret");
describe('getRequiredJwtSecret', () => {
    it('returns a configured secret with at least 32 characters', () => {
        const secret = 'a'.repeat(32);
        expect((0, jwt_secret_1.getRequiredJwtSecret)(secret)).toBe(secret);
    });
    it.each([undefined, '', 'short', 'a'.repeat(31), ` ${'a'.repeat(32)}`])('rejects a missing, too-short, or malformed secret', (secret) => {
        expect(() => (0, jwt_secret_1.getRequiredJwtSecret)(secret)).toThrow('JWT_SECRET must be set to a randomly generated value of at least 32 characters.');
    });
});
//# sourceMappingURL=jwt-secret.spec.js.map