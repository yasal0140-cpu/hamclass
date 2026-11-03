"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const permission_guard_1 = require("./permission.guard");
const permissions_1 = require("./permissions");
const permissions_decorator_1 = require("./permissions.decorator");
describe('role permission matrix', () => {
    it.each([
        ['user', 'users:read', false],
        ['moderator', 'ads:moderate', true],
        ['moderator', 'commission:manage', false],
        ['finance-admin', 'payments:read', true],
        ['finance-admin', 'users:suspend', false],
        ['finance-admin', 'users:read', false],
        ['super-admin', 'users:suspend', true],
        ['guest', 'users:read', false],
    ])('%s has permission %s: %s', (role, permission, allowed) => {
        expect((0, permissions_1.hasPermission)([role], permission)).toBe(allowed);
    });
});
describe('PermissionGuard', () => {
    const reflector = {
        getAllAndOverride: jest.fn(),
    };
    const guard = new permission_guard_1.PermissionGuard(reflector);
    it('allows roles with any required permission and rejects missing roles', () => {
        reflector.getAllAndOverride.mockReturnValue(['payments:read']);
        const requestContext = (roles) => ({
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({ getRequest: () => ({ user: { roles } }) }),
        });
        expect(guard.canActivate(requestContext(['finance-admin']))).toBe(true);
        expect(() => guard.canActivate(requestContext(['moderator']))).toThrow('You do not have permission for this action');
        expect(() => guard.canActivate(requestContext())).toThrow('You do not have permission for this action');
    });
    it('rejects protected routes without explicit permission metadata', () => {
        reflector.getAllAndOverride.mockReturnValue(undefined);
        const context = {
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({
                getRequest: () => ({ user: { roles: ['super-admin'] } }),
            }),
        };
        expect(() => guard.canActivate(context)).toThrow('You do not have permission for this action');
        expect(permissions_decorator_1.REQUIRED_PERMISSIONS).toBe('required-permissions');
    });
});
//# sourceMappingURL=permissions.spec.js.map