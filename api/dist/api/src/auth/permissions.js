"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasPermission = hasPermission;
exports.assertPermission = assertPermission;
const common_1 = require("@nestjs/common");
const rolePermissions = {
    user: new Set(),
    moderator: new Set([
        'users:suspend',
        'users:activate',
        'users:read',
        'ads:moderate',
        'reports:read',
    ]),
    'finance-admin': new Set([
        'commission:manage',
        'bookings:read',
        'payments:read',
        'metrics:read',
    ]),
    'super-admin': new Set([
        'users:suspend',
        'users:activate',
        'users:read',
        'ads:moderate',
        'reports:read',
        'commission:manage',
        'bookings:read',
        'payments:read',
        'metrics:read',
    ]),
};
function hasPermission(roles, permission) {
    return roles.some((role) => Object.prototype.hasOwnProperty.call(rolePermissions, role) &&
        rolePermissions[role].has(permission));
}
function assertPermission(roles, permission) {
    if (!hasPermission(roles, permission)) {
        throw new common_1.ForbiddenException('You do not have permission for this action');
    }
}
//# sourceMappingURL=permissions.js.map