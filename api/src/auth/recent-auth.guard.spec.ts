import { ForbiddenException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { RecentAuthGuard, RECENT_AUTH_WINDOW_MS } from './recent-auth.guard';

function contextWith(reauthenticatedAt: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: { reauthenticatedAt } }),
    }),
  } as unknown as ExecutionContext;
}

describe('RecentAuthGuard', () => {
  const guard = new RecentAuthGuard();

  it('accepts a password confirmation inside the window', () => {
    expect(
      guard.canActivate(contextWith(new Date(Date.now() - 60_000))),
    ).toBe(true);
  });

  it('rejects a confirmation older than the window', () => {
    expect(() =>
      guard.canActivate(
        contextWith(new Date(Date.now() - RECENT_AUTH_WINDOW_MS - 1000)),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects a session without a confirmation marker', () => {
    expect(() => guard.canActivate(contextWith(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('accepts an ISO string marker from the JWT/session layer', () => {
    expect(guard.canActivate(contextWith(new Date().toISOString()))).toBe(true);
  });
});
