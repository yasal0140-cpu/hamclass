import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard } from './rate-limit.guard';
import { RATE_LIMIT_KEY } from './rate-limit.decorator';

function createContext(ip = '127.0.0.1') {
  const headers = new Map<string, string>();
  const response = {
    setHeader: (name: string, value: string) => headers.set(name, value),
  };
  const request = { ip, headers: {} };
  const context = {
    getHandler: () => () => undefined,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
  return { context, headers, request };
}

function guardWith(options?: { limit: number; windowMs: number }) {
  const reflector = {
    getAllAndOverride: jest
      .fn()
      .mockReturnValue(
        options
          ? {
              name: 'test:route',
              limit: options.limit,
              windowMs: options.windowMs,
            }
          : undefined,
      ),
  } as unknown as Reflector;
  return { guard: new RateLimitGuard(reflector), reflector };
}

describe('RateLimitGuard', () => {
  it('allows routes without a limit decorator', () => {
    const { guard } = guardWith();
    expect(guard.canActivate(createContext().context)).toBe(true);
  });

  it('allows requests under the limit and blocks the next one', () => {
    const { guard } = guardWith({ limit: 2, windowMs: 60_000 });
    const { context, headers } = createContext();

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow(HttpException);
    expect(headers.get('Retry-After')).toBe('60');
  });

  it('tracks buckets per client IP', () => {
    const { guard } = guardWith({ limit: 1, windowMs: 60_000 });
    const first = createContext('10.0.0.1');
    const second = createContext('10.0.0.2');

    expect(guard.canActivate(first.context)).toBe(true);
    expect(guard.canActivate(second.context)).toBe(true);
    expect(() => guard.canActivate(first.context)).toThrow(HttpException);
  });

  it('reads the limit metadata from handler or class', () => {
    const { guard, reflector } = guardWith({ limit: 1, windowMs: 1000 });
    guard.canActivate(createContext().context);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(RATE_LIMIT_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
  });
});
