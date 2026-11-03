import { PermissionGuard } from './permission.guard';
import { hasPermission } from './permissions';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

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
  ] as const)(
    '%s has permission %s: %s',
    (role, permission, allowed) => {
      expect(hasPermission([role], permission)).toBe(allowed);
    },
  );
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
