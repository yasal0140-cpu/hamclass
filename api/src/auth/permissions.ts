import { ForbiddenException } from '@nestjs/common';

export type AppRole =
  | 'user'
  | 'moderator'
  | 'support'
  | 'finance-admin'
  | 'super-admin';

export type Permission =
  | 'users:suspend'
  | 'users:activate'
  | 'users:read'
  | 'users:note'
  | 'roles:manage'
  | 'ads:moderate'
  | 'reviews:moderate'
  | 'reports:read'
  | 'reports:resolve'
  | 'commission:manage'
  | 'settings:read'
  | 'settings:manage'
  | 'settings:approve'
  | 'bookings:read'
  | 'payments:read'
  | 'finance:read'
  | 'exports:finance'
  | 'exports:all'
  | 'audit:read'
  | 'payouts:manage'
  | 'metrics:read'
  | 'universities:manage'
  | 'resources:moderate'
  | 'email:manage'
  | 'analytics:read'
  | 'ops:read';

const rolePermissions: Record<AppRole, ReadonlySet<Permission>> = {
  user: new Set(),
  moderator: new Set([
    'users:suspend',
    'users:activate',
    'users:read',
    'users:note',
    'ads:moderate',
    'reviews:moderate',
    'reports:read',
    'reports:resolve',
    'resources:moderate',
    'ops:read',
  ]),
  support: new Set([
    'users:read',
    'users:note',
    'reports:read',
    'ops:read',
  ]),
  'finance-admin': new Set([
    'commission:manage',
    'settings:read',
    'settings:manage',
    'settings:approve',
    'bookings:read',
    'payments:read',
    'finance:read',
    'exports:finance',
    'payouts:manage',
    'metrics:read',
    'ops:read',
  ]),
  'super-admin': new Set([
    'users:suspend',
    'users:activate',
    'users:read',
    'users:note',
    'roles:manage',
    'ads:moderate',
    'reviews:moderate',
    'reports:read',
    'reports:resolve',
    'commission:manage',
    'settings:read',
    'settings:manage',
    'settings:approve',
    'bookings:read',
    'payments:read',
    'finance:read',
    'exports:finance',
    'exports:all',
    'audit:read',
    'payouts:manage',
    'metrics:read',
    'universities:manage',
    'resources:moderate',
    'email:manage',
    'analytics:read',
    'ops:read',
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
