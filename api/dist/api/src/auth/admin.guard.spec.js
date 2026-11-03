"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const admin_guard_1 = require("./admin.guard");
describe('AdminGuard', () => {
    const guard = new admin_guard_1.AdminGuard();
    it('allows a super-admin', () => {
        const context = {
            switchToHttp: () => ({
                getRequest: () => ({ user: { roles: ['super-admin'] } }),
            }),
        };
        expect(guard.canActivate(context)).toBe(true);
    });
    it.each([undefined, { roles: ['user'] }, { roles: ['moderator'] }])('rejects non-super-admin users', (user) => {
        const context = {
            switchToHttp: () => ({ getRequest: () => ({ user }) }),
        };
        expect(() => guard.canActivate(context)).toThrow(common_1.ForbiddenException);
    });
});
//# sourceMappingURL=admin.guard.spec.js.map