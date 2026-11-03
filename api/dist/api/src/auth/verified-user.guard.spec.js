"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const verified_user_guard_1 = require("./verified-user.guard");
describe('VerifiedUserGuard', () => {
    const guard = new verified_user_guard_1.VerifiedUserGuard();
    const context = (user) => ({
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    });
    it('allows verified active adult accounts', () => {
        expect(guard.canActivate(context({
            status: 'active',
            emailVerified: true,
            adultConfirmedAt: new Date(),
        }))).toBe(true);
    });
    it.each([
        [{ status: 'suspended', emailVerified: true, adultConfirmedAt: new Date() }],
        [{ status: 'active', emailVerified: false, adultConfirmedAt: new Date() }],
        [{ status: 'active', emailVerified: true, adultConfirmedAt: null }],
    ])('rejects accounts that cannot perform protected activity', (user) => {
        expect(() => guard.canActivate(context(user))).toThrow(common_1.ForbiddenException);
    });
});
//# sourceMappingURL=verified-user.guard.spec.js.map