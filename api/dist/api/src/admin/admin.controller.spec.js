"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const constants_1 = require("@nestjs/common/constants");
const admin_controller_1 = __importDefault(require("./admin.controller"));
const permission_guard_1 = require("../auth/permission.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const auth_guard_1 = require("../auth/auth.guard");
describe('AdminController authorization', () => {
    it('requires authentication and per-route permission checks', () => {
        expect(Reflect.getMetadata(constants_1.GUARDS_METADATA, admin_controller_1.default)).toEqual([
            auth_guard_1.AuthGuard,
            permission_guard_1.PermissionGuard,
        ]);
    });
    it.each([
        ['suspendUser', 'users:suspend'],
        ['activateUser', 'users:activate'],
        ['getAllUsers', 'users:read'],
        ['setCommission', 'commission:manage'],
        ['disableAd', 'ads:moderate'],
        ['getReports', 'reports:read'],
        ['getAllBookings', 'bookings:read'],
        ['getAllPayments', 'payments:read'],
        ['getPilotMetrics', 'metrics:read'],
    ])('requires %s permission on the route', (method, permission) => {
        const handler = Object.getOwnPropertyDescriptor(admin_controller_1.default.prototype, method)?.value;
        expect(Reflect.getMetadata(permissions_decorator_1.REQUIRED_PERMISSIONS, handler)).toEqual([
            permission,
        ]);
    });
});
//# sourceMappingURL=admin.controller.spec.js.map