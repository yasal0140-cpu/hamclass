import { Injectable, NestMiddleware } from '@nestjs/common';

type RequestLike = {
  path?: string;
  originalUrl?: string;
  url?: string;
  secure?: boolean;
  headers: { 'x-forwarded-proto'?: string | string[] };
};

type ResponseLike = {
  setHeader(name: string, value: string): void;
};

const API_CSP =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const DOCS_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

export function isDocsPath(path: string | undefined): boolean {
  return Boolean(path && /(^|\/)docs(\/|$)/.test(path));
}

@Injectable()
export class SecurityHeadersMiddleware implements NestMiddleware {
  use(request: RequestLike, response: ResponseLike, next: () => void) {
    const path = request.path ?? request.originalUrl ?? request.url;
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()',
    );
    response.setHeader(
      'Content-Security-Policy',
      isDocsPath(path) ? DOCS_CSP : API_CSP,
    );

    const forwarded = request.headers['x-forwarded-proto'];
    const proto = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (request.secure || proto === 'https') {
      response.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }
    next();
  }
}
