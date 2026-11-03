"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const user_controller_1 = __importDefault(require("./user.controller"));
describe('UserController session login/logout', () => {
    const userService = { authenticate: jest.fn() };
    const sessions = {
        createSession: jest.fn(),
        revokeSession: jest.fn(),
        revokeAllSessions: jest.fn(),
    };
    const passwordResets = {
        requestReset: jest.fn(),
        resetPassword: jest.fn(),
    };
    let controller;
    const response = { setHeader: jest.fn() };
    beforeEach(() => {
        jest.clearAllMocks();
        controller = new user_controller_1.default(userService, sessions, passwordResets);
    });
    it('creates a cookie session and does not return a bearer token', async () => {
        userService.authenticate.mockResolvedValue({
            id: 'user-1',
            email: 'user@example.com',
            username: 'student',
        });
        sessions.createSession.mockResolvedValue({
            token: 'signed-cookie-token',
            sessionId: 'session-1',
        });
        const result = await controller.login({ identifier: 'student', password: 'password', returnTo: '/bookings' }, {
            ip: '192.0.2.1',
            headers: { cookie: 'theme=dark; session=old-session-token' },
        }, response);
        expect(sessions.createSession).toHaveBeenCalledWith({ id: 'user-1', email: 'user@example.com' }, 'old-session-token');
        expect(response.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('session=signed-cookie-token; HttpOnly; SameSite=Lax'));
        expect(result).toEqual({
            user: {
                id: 'user-1',
                email: 'user@example.com',
                username: 'student',
            },
            returnTo: '/bookings',
        });
        expect(result).not.toHaveProperty('accessToken');
    });
    it('uses a generic error for all invalid credentials', async () => {
        userService.authenticate.mockResolvedValue(null);
        await expect(controller.login({ identifier: 'unknown', password: 'wrong' }, { ip: '192.0.2.1' }, response)).rejects.toThrow(new common_1.UnauthorizedException('Invalid credentials'));
        expect(sessions.createSession).not.toHaveBeenCalled();
    });
    it('revokes the current session or every session and clears the cookie', async () => {
        await controller.logout({ user: { id: 'user-1', sessionId: 'session-1' } }, response);
        await controller.logoutAll({ user: { id: 'user-1' } }, response);
        expect(sessions.revokeSession).toHaveBeenCalledWith('user-1', 'session-1');
        expect(sessions.revokeAllSessions).toHaveBeenCalledWith('user-1');
        expect(response.setHeader).toHaveBeenNthCalledWith(1, 'Set-Cookie', expect.stringContaining('Max-Age=0'));
        expect(response.setHeader).toHaveBeenNthCalledWith(2, 'Set-Cookie', expect.stringContaining('Max-Age=0'));
    });
});
//# sourceMappingURL=user.controller.spec.js.map