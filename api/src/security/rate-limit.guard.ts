import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FixedWindowLimiter } from '../auth/fixed-window-limiter';
import { RATE_LIMIT_KEY, RateLimitOptions } from './rate-limit.decorator';

type RateLimitRequest = {
  ip?: string;
  socket?: { remoteAddress?: string };
  headers?: { 'x-forwarded-for'?: string | string[] };
};

type RateLimitResponse = {
  setHeader(name: string, value: string): void;
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiter = new FixedWindowLimiter();
  private requests = 0;

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!options) return true;

    const request = context.switchToHttp().getRequest<RateLimitRequest>();
    const response = context.switchToHttp().getResponse<RateLimitResponse>();
    const forwarded = request.headers?.['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(',')[0];
    const ip =
      request.ip?.trim() ||
      forwardedIp?.trim() ||
      request.socket?.remoteAddress ||
      'unknown';
    const key = `${options.name}:${ip}`;

    this.requests += 1;
    if (this.requests % 500 === 0) {
      this.limiter.prune(24 * 60 * 60 * 1000);
    }

    if (this.limiter.consume(key, options.limit, options.windowMs)) {
      return true;
    }

    response.setHeader(
      'Retry-After',
      String(Math.max(1, Math.ceil(options.windowMs / 1000))),
    );
    throw new HttpException(
      {
        statusCode: 429,
        message: 'Too many requests. Please try again later.',
        error: 'Too Many Requests',
      },
      429,
    );
  }
}
