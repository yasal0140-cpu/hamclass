export const SESSION_COOKIE_NAME = 'session';
export const SESSION_ABSOLUTE_TTL_SECONDS = 7 * 24 * 60 * 60;

type HeaderRequest = { headers?: { cookie?: string } };
type HeaderResponse = { setHeader(name: string, value: string): void };

export function readSessionCookie(request: HeaderRequest) {
  const cookie = request.headers?.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  return cookie?.slice(SESSION_COOKIE_NAME.length + 1) || null;
}

export function setSessionCookie(response: HeaderResponse, token: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_ABSOLUTE_TTL_SECONDS}${secure}`,
  );
}

export function clearSessionCookie(response: HeaderResponse) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`,
  );
}
