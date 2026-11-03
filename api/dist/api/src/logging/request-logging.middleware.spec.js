"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const request_logging_middleware_1 = require("./request-logging.middleware");
describe('RequestLoggingMiddleware', () => {
    it('logs only the request ID, route, latency, and status', () => {
        const middleware = new request_logging_middleware_1.RequestLoggingMiddleware();
        const logger = jest
            .spyOn(common_1.Logger.prototype, 'log')
            .mockImplementation(() => undefined);
        const request = {
            baseUrl: '/api/v1',
            body: {
                password: 'secret-password',
                token: 'secret-token',
                cardNumber: '4111111111111111',
            },
            headers: { authorization: 'Bearer secret-token' },
            method: 'POST',
            route: { path: '/payments/:id' },
        };
        let finish;
        const response = {
            on(_event, listener) {
                finish = listener;
            },
            setHeader: jest.fn(),
            statusCode: 201,
        };
        const next = jest.fn();
        const now = jest
            .spyOn(Date, 'now')
            .mockReturnValueOnce(100)
            .mockReturnValueOnce(125);
        middleware.use(request, response, next);
        finish?.();
        expect(next).toHaveBeenCalledTimes(1);
        expect(response.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
        expect(logger).toHaveBeenCalledTimes(1);
        const loggedFields = JSON.parse(logger.mock.calls[0][0]);
        expect(loggedFields).toMatchObject({
            route: '/api/v1/payments/:id',
            latencyMs: 25,
            status: 201,
        });
        expect(JSON.stringify(loggedFields)).not.toMatch(/secret-password|secret-token|4111111111111111/);
        now.mockRestore();
        logger.mockRestore();
    });
});
//# sourceMappingURL=request-logging.middleware.spec.js.map