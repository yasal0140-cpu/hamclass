import { ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('allows an administrator', () => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ user: { role: 'admin' } }) }),
    };

    expect(guard.canActivate(context as any)).toBe(true);
  });

  it.each([undefined, { role: 'user' }, { role: 'tutor' }])(
    'rejects non-admin users',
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
