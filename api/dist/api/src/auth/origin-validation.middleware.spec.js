"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const origin_validation_middleware_1 = require("./origin-validation.middleware");
describe('OriginValidationMiddleware', () => {
    const originalOrigin = process.env.CORS_ORIGIN;
    const middleware = new origin_validation_middleware_1.OriginValidationMiddleware();
    beforeAll(() => {
        process.env.CORS_ORIGIN = 'https://course.test';
    });
    afterAll(() => {
        if (originalOrigin === undefined) {
            delete process.env.CORS_ORIGIN;
        }
        else {
            process.env.CORS_ORIGIN = originalOrigin;
        }
    });
    it('allows same-origin state-changing requests with a session cookie', () => {
        const next = jest.fn();
        const response = { status: jest.fn(), json: jest.fn() };
        middleware.use({
            method: 'POST',
            headers: {
                cookie: 'session=opaque-token',
                origin: 'https://course.test',
            },
        }, response, next);
        expect(next).toHaveBeenCalled();
        expect(response.status).not.toHaveBeenCalled();
    });
    it.each([undefined, 'https://attacker.test'])('rejects missing or external origins: %s', (origin) => {
        const next = jest.fn();
        const response = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn(),
        };
        middleware.use({
            method: 'DELETE',
            headers: { cookie: 'session=opaque-token', origin },
        }, response, next);
        expect(response.status).toHaveBeenCalledWith(403);
        expect(response.json).toHaveBeenCalledWith({
            statusCode: 403,
            message: 'Invalid request origin',
        });
        expect(next).not.toHaveBeenCalled();
    });
    it('does not apply cookie-origin checks to requests without a session cookie', () => {
        const next = jest.fn();
        middleware.use({ method: 'POST', headers: { origin: 'https://attacker.test' } }, { status: jest.fn(), json: jest.fn() }, next);
        expect(next).toHaveBeenCalled();
    });
});
//# sourceMappingURL=origin-validation.middleware.spec.js.map