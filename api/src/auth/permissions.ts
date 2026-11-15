import { ForbiddenException } from '@nestjs/common';

export type AppRole = 'user' | 'moderator' | 'finance-admin' | 'super-admin';

export type Permission =
  | 'users:suspend'
  | 'users:activate'
  | 'users:read'
  | 'ads:moderate'
  | 'reviews:moderate'
  | 'reports:read'
  | 'reports:resolve'
  | 'commission:manage'
  | 'bookings:read'
  | 'payments:read'
  | 'payouts:manage'
  | 'metrics:read'
  | 'universities:manage'
  | 'resources:moderate';

const rolePermissions: Record<AppRole, ReadonlySet<Permission>> = {
  user: new Set(),
  moderator: new Set([
    'users:suspend',
    'users:activate',
    'users:read',
    'ads:moderate',
    'reviews:moderate',
    'reports:read',
    'reports:resolve',
    'resources:moderate',
  ]),
  'finance-admin': new Set([
    'commission:manage',
    'bookings:read',
    'payments:read',
    'payouts:manage',
    'metrics:read',
  ]),
  'super-admin': new Set([
    'users:suspend',
    'users:activate',
    'users:read',
    'ads:moderate',
    'reviews:moderate',
    'reports:read',
    'reports:resolve',
    'commission:manage',
    'bookings:read',
    'payments:read',
    'payouts:manage',
    'metrics:read',
    'universities:manage',
    'resources:moderate',
  ]),
};

export function hasPermission(
  roles: readonly string[],
  permission: Permission,
) {
  return roles.some(
    (role) =>
      Object.prototype.hasOwnProperty.call(rolePermissions, role) &&
      rolePermissions[role as AppRole].has(permission),
  );
}

export function assertPermission(
  roles: readonly string[],
  permission: Permission,
) {
  if (!hasPermission(roles, permission)) {
    throw new ForbiddenException('You do not have permission for this action');
  }
}
