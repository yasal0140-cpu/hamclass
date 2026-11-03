import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from './session-cookie';

describe('session cookie helpers', () => {
  it('reads the session cookie without relying on cookie-parser', () => {
    expect(
      readSessionCookie({
        headers: { cookie: 'theme=dark; session=jwt.value; other=x' },
      }),
    ).toBe('jwt.value');
    expect(readSessionCookie({ headers: { cookie: 'theme=dark' } })).toBeNull();
  });

  it('sets an HttpOnly SameSite=Lax cookie with Secure in production', () => {
    const prior = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const response = { setHeader: jest.fn() };
    setSessionCookie(response, 'jwt.value');
    expect(response.setHeader).toHaveBeenCalledWith(
      'Set-Cookie',
      expect.stringContaining(
        'session=jwt.value; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800; Secure',
      ),
    );
    if (prior === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prior;
  });

  it('expires the cookie on logout', () => {
    const response = { setHeader: jest.fn() };
    clearSessionCookie(response);
    expect(response.setHeader).toHaveBeenCalledWith(
      'Set-Cookie',
      expect.stringContaining('session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'),
    );
  });
});
