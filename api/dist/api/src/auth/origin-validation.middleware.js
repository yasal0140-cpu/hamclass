"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OriginValidationMiddleware = void 0;
const common_1 = require("@nestjs/common");
const session_cookie_1 = require("./session-cookie");
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
let OriginValidationMiddleware = class OriginValidationMiddleware {
    use(request, response, next) {
        const hasSessionCookie = request.headers.cookie
            ?.split(';')
            .some((part) => part.trim().startsWith(`${session_cookie_1.SESSION_COOKIE_NAME}=`));
        if (!hasSessionCookie || !STATE_CHANGING_METHODS.has(request.method || '')) {
            next();
            return;
        }
        const expectedOrigin = new URL(process.env.CORS_ORIGIN ||
            process.env.FRONTEND_URL ||
            'http://localhost:3000').origin;
        if (request.headers.origin !== expectedOrigin) {
            response.status(403).json({
                statusCode: 403,
                message: 'Invalid request origin',
            });
            return;
        }
        next();
    }
};
exports.OriginValidationMiddleware = OriginValidationMiddleware;
exports.OriginValidationMiddleware = OriginValidationMiddleware = __decorate([
    (0, common_1.Injectable)()
], OriginValidationMiddleware);
//# sourceMappingURL=origin-validation.middleware.js.map