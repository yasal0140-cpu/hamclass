import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit';

export type RateLimitOptions = {
  /** Stable bucket name, e.g. 'search:ads' or 'payments:create'. */
  name: string;
  limit: number;
  windowMs: number;
};

/** Applies an IP-scoped fixed-window limit to one route. */
export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);
