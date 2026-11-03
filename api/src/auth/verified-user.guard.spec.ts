import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { VerifiedUserGuard } from './verified-user.guard';

describe('VerifiedUserGuard', () => {
  const guard = new VerifiedUserGuard();
  const context = (user: object) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as ExecutionContext;

  it('allows verified active adult accounts', () => {
    expect(
      guard.canActivate(
        context({
          status: 'active',
          emailVerified: true,
          adultConfirmedAt: new Date(),
        }),
      ),
    ).toBe(true);
  });

  it.each([
    [{ status: 'suspended', emailVerified: true, adultConfirmedAt: new Date() }],
    [{ status: 'active', emailVerified: false, adultConfirmedAt: new Date() }],
    [{ status: 'active', emailVerified: true, adultConfirmedAt: null }],
  ])('rejects accounts that cannot perform protected activity', (user) => {
    expect(() => guard.canActivate(context(user))).toThrow(ForbiddenException);
  });
});
