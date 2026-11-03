import { PermissionGuard } from './permission.guard';
import { hasPermission } from './permissions';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

describe('role permission matrix', () => {
  const permissions = [
    'users:suspend',
    'users:activate',
    'users:read',
    'ads:moderate',
    'reports:read',
    'commission:manage',
    'bookings:read',
    'payments:read',
    'metrics:read',
    'universities:manage',
  ] as const;
  const expected: Record<string, readonly string[]> = {
    user: [],
    moderator: [
      'users:suspend',
      'users:activate',
      'users:read',
      'ads:moderate',
      'reports:read',
    ],
    'finance-admin': [
      'commission:manage',
      'bookings:read',
      'payments:read',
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

  it('rejects protected routes without explicit permission metadata', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles: ['super-admin'] } }),
      }),
    } as any;
    expect(() => guard.canActivate(context)).toThrow(
      'You do not have permission for this action',
    );
    expect(REQUIRED_PERMISSIONS).toBe('required-permissions');
  });
});
