"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const passport_jwt_1 = require("passport-jwt");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const jwt_secret_1 = require("../config/jwt-secret");
const session_cookie_1 = require("./session-cookie");
const ASSIGNED_ROLES = new Set([
    'user',
    'moderator',
    'finance-admin',
    'super-admin',
]);
function extractSessionToken(request) {
    return (0, session_cookie_1.readSessionCookie)(request);
}
let JwtStrategy = class JwtStrategy extends (0, passport_1.PassportStrategy)(passport_jwt_1.Strategy) {
    constructor(prisma) {
        super({
            jwtFromRequest: passport_jwt_1.ExtractJwt.fromExtractors([extractSessionToken]),
            ignoreExpiration: false,
            secretOrKey: (0, jwt_secret_1.getRequiredJwtSecret)(process.env.JWT_SECRET),
            passReqToCallback: true,
        });
        this.prisma = prisma;
    }
    async validate(request, payload) {
        const token = extractSessionToken(request);
        if (!token || !payload.sid) {
            throw new common_1.UnauthorizedException('Session is invalid');
        }
        const now = new Date();
        const session = await this.prisma.session.findUnique({
            where: { id: payload.sid },
            include: {
                user: { include: { userRoles: { include: { role: true } } } },
            },
        });
        if (!session ||
            session.userId !== payload.sub ||
            session.revokedAt ||
            session.expiresAt <= now ||
            session.absoluteExpiresAt <= now ||
            session.tokenHash !==
                (0, crypto_1.createHash)('sha256').update(token).digest('hex')) {
            throw new common_1.UnauthorizedException('Session is invalid');
        }
        const user = session.user;
        const roles = user.userRoles.map(({ role }) => role.name);
        if (!roles.some((role) => ASSIGNED_ROLES.has(role))) {
            throw new common_1.UnauthorizedException('Account role is not assigned');
        }
        if (!user.emailVerified) {
            throw new common_1.UnauthorizedException('Email not verified');
        }
        if (user.status !== 'active' || user.deletedAt) {
            throw new common_1.UnauthorizedException('Account is not active');
        }
        if (!user.adultConfirmedAt &&
            request.path !== '/api/v1/users/confirm-age') {
            throw new common_1.UnauthorizedException('Age confirmation required');
        }
        const refreshed = await this.prisma.session.updateMany({
            where: {
                id: session.id,
                revokedAt: null,
                expiresAt: { gt: now },
                absoluteExpiresAt: { gt: now },
                tokenHash: session.tokenHash,
            },
            data: {
                lastActivityAt: now,
                expiresAt: new Date(Math.min(now.getTime() + 30 * 60 * 1000, session.absoluteExpiresAt.getTime())),
            },
        });
        if (refreshed.count !== 1) {
            throw new common_1.UnauthorizedException('Session is no longer active');
        }
        const { passwordHash, userRoles: _userRoles, ...result } = user;
        return {
            ...result,
            roles,
            sessionId: session.id,
        };
    }
};
JwtStrategy = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], JwtStrategy);
exports.default = JwtStrategy;
//# sourceMappingURL=jwt.strategy.js.map