import { Injectable, NestMiddleware } from '@nestjs/common';

type RequestLike = {
  path?: string;
  url?: string;
  secure?: boolean;
  headers: {
    host?: string;
    'x-forwarded-proto'?: string | string[];
  };
};

type ResponseLike = {
  redirect(status: number, url: string): void;
};

/** Redirects plaintext requests when TLS is expected (production or opt-in). */
@Injectable()
export class HttpsEnforcementMiddleware implements NestMiddleware {
  use(request: RequestLike, response: ResponseLike, next: () => void) {
    const enforced =
      process.env.ENFORCE_HTTPS === 'true' ||
      process.env.NODE_ENV === 'production';
    if (!enforced) {
      next();
      return;
    }

    const path = request.path ?? request.url ?? '';
    // Local liveness probes may stay on the internal network.
    if (path === '/health' || path.startsWith('/health/')) {
      next();
      return;
    }

    const forwarded = request.headers['x-forwarded-proto'];
    const proto = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (request.secure || proto === 'https') {
      next();
      return;
    }

    const host = request.headers.host;
    if (!host) {
      next();
      return;
    }
    response.redirect(308, `https://${host}${request.url ?? '/'}`);
  }
}
