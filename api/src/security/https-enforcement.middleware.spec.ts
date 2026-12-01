import { HttpsEnforcementMiddleware } from './https-enforcement.middleware';

function createResponse() {
  return { redirect: jest.fn() };
}

describe('HttpsEnforcementMiddleware', () => {
  const middleware = new HttpsEnforcementMiddleware();
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('does nothing when HTTPS enforcement is off', () => {
    delete process.env.ENFORCE_HTTPS;
    process.env.NODE_ENV = 'test';
    const response = createResponse();
    const next = jest.fn();

    middleware.use(
      { url: '/api/v1/universities', headers: {} },
      response,
      next,
    );

    expect(next).toHaveBeenCalled();
    expect(response.redirect).not.toHaveBeenCalled();
  });

  it('redirects plaintext requests when enforced', () => {
    process.env.ENFORCE_HTTPS = 'true';
    process.env.NODE_ENV = 'test';
    const response = createResponse();

    middleware.use(
      {
        url: '/api/v1/users/me?tab=security',
        headers: { host: 'example.test' },
      },
      response,
      jest.fn(),
    );

    expect(response.redirect).toHaveBeenCalledWith(
      308,
      'https://example.test/api/v1/users/me?tab=security',
    );
  });

  it('allows a request already forwarded as HTTPS', () => {
    process.env.ENFORCE_HTTPS = 'true';
    const response = createResponse();
    const next = jest.fn();

    middleware.use(
      {
        url: '/api/v1/users/me',
        headers: { host: 'example.test', 'x-forwarded-proto': 'https' },
      },
      response,
      next,
    );

    expect(next).toHaveBeenCalled();
    expect(response.redirect).not.toHaveBeenCalled();
  });

  it('keeps local liveness probes on plain HTTP', () => {
    process.env.ENFORCE_HTTPS = 'true';
    process.env.NODE_ENV = 'test';
    const response = createResponse();
    const next = jest.fn();

    middleware.use(
      { path: '/health', url: '/health', headers: {} },
      response,
      next,
    );

    expect(next).toHaveBeenCalled();
    expect(response.redirect).not.toHaveBeenCalled();
  });
});
