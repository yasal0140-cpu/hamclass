"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_ABSOLUTE_TTL_SECONDS = exports.SESSION_COOKIE_NAME = void 0;
exports.readSessionCookie = readSessionCookie;
exports.setSessionCookie = setSessionCookie;
exports.clearSessionCookie = clearSessionCookie;
exports.SESSION_COOKIE_NAME = 'session';
exports.SESSION_ABSOLUTE_TTL_SECONDS = 7 * 24 * 60 * 60;
function readSessionCookie(request) {
    const cookie = request.headers?.cookie
        ?.split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${exports.SESSION_COOKIE_NAME}=`));
    return cookie?.slice(exports.SESSION_COOKIE_NAME.length + 1) || null;
}
function setSessionCookie(response, token) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    response.setHeader('Set-Cookie', `${exports.SESSION_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${exports.SESSION_ABSOLUTE_TTL_SECONDS}${secure}`);
}
function clearSessionCookie(response) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    response.setHeader('Set-Cookie', `${exports.SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`);
}
//# sourceMappingURL=session-cookie.js.map