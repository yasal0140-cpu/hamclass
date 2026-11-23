import { PermissionGuard } from './permission.guard';
import { hasPermission } from './permissions';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

describe('role permission matrix', () => {
  const permissions = [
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
  ] as const;
  const expected: Record<string, readonly string[]> = {
    user: [],
    moderator: [
      'users:suspend',
      'users:activate',
      'users:read',
      'users:note',
      'ads:moderate',
      'reviews:moderate',
      'reports:read',
      'reports:resolve',
      'resources:moderate',
    ],
    support: ['users:read', 'users:note', 'reports:read'],
    'finance-admin': [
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
    ],
    'super-admin': permissions,
  };

  it.each(Object.keys(expected))('checks every permission for %s', (role) => {
    for (const permission of permissions) {
      expect(hasPermission([role], permission)).toBe(
        expected[role].includes(permission),
      );
    }
  });

  it('keeps support and moderator out of finance, audit and role changes', () => {
    for (const role of ['support', 'moderator']) {
      expect(hasPermission([role], 'finance:read')).toBe(false);
      expect(hasPermission([role], 'audit:read')).toBe(false);
      expect(hasPermission([role], 'roles:manage')).toBe(false);
      expect(hasPermission([role], 'settings:manage')).toBe(false);
      expect(hasPermission([role], 'exports:all')).toBe(false);
    }
  });

  it('denies guest and missing role contexts', () => {
    for (const permission of permissions) {
      expect(hasPermission(['guest'], permission)).toBe(false);
      expect(hasPermission([], permission)).toBe(false);
    }
  });
});

describe('PermissionGuard', () => {
  const reflector = {
    getAllAndOverride: jest.fn(),
  };
  const guard = new PermissionGuard(reflector as any);

  it('allows roles with any required permission and rejects missing roles', () => {
    reflector.getAllAndOverride.mockReturnValue(['payments:read']);
    const requestContext = (roles?: string[]) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user: { roles } }) }),
      }) as any;

    expect(guard.canActivate(requestContext(['finance-admin']))).toBe(true);
    expect(() => guard.canActivate(requestContext(['moderator']))).toThrow(
      'You do not have permission for this action',
    );
    expect(() => guard.canActivate(requestContext())).toThrow(
      'You do not have permission for this action',
    );
  });

  it('allows routes without explicit permission metadata', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles: ['super-admin'] } }),
      }),
    } as any;
    expect(guard.canActivate(context)).toBe(true);
    expect(REQUIRED_PERMISSIONS).toBe('required-permissions');
  });
});
