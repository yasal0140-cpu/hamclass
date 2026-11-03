"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RequestLoggingMiddleware_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequestLoggingMiddleware = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
let RequestLoggingMiddleware = RequestLoggingMiddleware_1 = class RequestLoggingMiddleware {
    constructor() {
        this.logger = new common_1.Logger(RequestLoggingMiddleware_1.name);
    }
    use(request, response, next) {
        const requestId = (0, crypto_1.randomUUID)();
        const startTime = Date.now();
        response.setHeader('X-Request-Id', requestId);
        response.on('finish', () => {
            const route = request.route
                ? `${request.baseUrl}${Array.isArray(request.route.path) ? request.route.path.join('|') : request.route.path}`
                : 'unmatched';
            this.logger.log(JSON.stringify({
                requestId,
                route,
                latencyMs: Date.now() - startTime,
                status: response.statusCode,
            }));
        });
        next();
    }
};
exports.RequestLoggingMiddleware = RequestLoggingMiddleware;
exports.RequestLoggingMiddleware = RequestLoggingMiddleware = RequestLoggingMiddleware_1 = __decorate([
    (0, common_1.Injectable)()
], RequestLoggingMiddleware);
//# sourceMappingURL=request-logging.middleware.js.map