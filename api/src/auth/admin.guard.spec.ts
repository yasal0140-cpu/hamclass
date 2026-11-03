import { ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('allows a super-admin', () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles: ['super-admin'] } }),
      }),
    };

    expect(guard.canActivate(context as any)).toBe(true);
  });

  it.each([undefined, { roles: ['user'] }, { roles: ['moderator'] }])(
    'rejects non-super-admin users',
    (user) => {
      const context = {
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      };

      expect(() => guard.canActivate(context as any)).toThrow(
        ForbiddenException,
      );
    },
  );
});
