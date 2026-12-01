import {
  SecurityHeadersMiddleware,
  isDocsPath,
} from './security-headers.middleware';

function createResponse() {
  const headers = new Map<string, string>();
  return {
    headers,
    setHeader: (name: string, value: string) => headers.set(name, value),
  };
}

describe('SecurityHeadersMiddleware', () => {
  const middleware = new SecurityHeadersMiddleware();

  it('sets strict headers for API responses', () => {
    const response = createResponse();
    const next = jest.fn();

    middleware.use(
      { path: '/api/v1/universities', headers: {} },
      response,
      next,
    );

    expect(next).toHaveBeenCalled();
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "default-src 'none'",
    );
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "frame-ancestors 'none'",
    );
    expect(response.headers.get('Strict-Transport-Security')).toBeUndefined();
  });

  it('relaxes CSP only for Swagger docs pages', () => {
    expect(isDocsPath('/api/v1/docs')).toBe(true);
    expect(isDocsPath('/api/v1/docs/swagger-ui-bundle.js')).toBe(true);
    expect(isDocsPath('/api/v1/universities')).toBe(false);

    const response = createResponse();
    middleware.use({ path: '/api/v1/docs', headers: {} }, response, jest.fn());
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "script-src 'self' 'unsafe-inline'",
    );
  });

  it('adds HSTS only when the request arrived over HTTPS', () => {
    const direct = createResponse();
    middleware.use(
      { path: '/api/v1/users/me', secure: true, headers: {} },
      direct,
      jest.fn(),
    );
    expect(direct.headers.get('Strict-Transport-Security')).toContain(
      'max-age=31536000',
    );

    const proxied = createResponse();
    middleware.use(
      {
        path: '/api/v1/users/me',
        headers: { 'x-forwarded-proto': 'https' },
      },
      proxied,
      jest.fn(),
    );
    expect(proxied.headers.get('Strict-Transport-Security')).toContain(
      'includeSubDomains',
    );
  });
});
