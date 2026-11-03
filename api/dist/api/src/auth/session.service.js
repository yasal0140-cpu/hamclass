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
exports.SessionService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const crypto_1 = require("crypto");
const uuid_1 = require("uuid");
const prisma_service_1 = require("../prisma/prisma.service");
const session_cookie_1 = require("./session-cookie");
const IDLE_TTL_MS = 30 * 60 * 1000;
const ABSOLUTE_TTL_MS = session_cookie_1.SESSION_ABSOLUTE_TTL_SECONDS * 1000;
function hashToken(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
let SessionService = class SessionService {
    constructor(prisma, jwt) {
        this.prisma = prisma;
        this.jwt = jwt;
    }
    async createSession(user, previousToken) {
        const now = new Date();
        const id = (0, uuid_1.v4)();
        const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_TTL_MS);
        const token = this.jwt.sign({ sub: user.id, email: user.email, sid: id }, { expiresIn: session_cookie_1.SESSION_ABSOLUTE_TTL_SECONDS });
        const expiresAt = new Date(Math.min(now.getTime() + IDLE_TTL_MS, absoluteExpiresAt.getTime()));
        await this.prisma.$transaction(async (transaction) => {
            if (previousToken) {
                await transaction.session.updateMany({
                    where: {
                        tokenHash: hashToken(previousToken),
                        revokedAt: null,
                    },
                    data: { revokedAt: now },
                });
            }
            await transaction.session.create({
                data: {
                    id,
                    userId: user.id,
                    tokenHash: hashToken(token),
                    expiresAt,
                    absoluteExpiresAt,
                    lastActivityAt: now,
                },
            });
        });
        return { token, sessionId: id };
    }
    async revokeSession(userId, sessionId) {
        await this.prisma.session.updateMany({
            where: { id: sessionId, userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    }
    async revokeAllSessions(userId) {
        await this.prisma.session.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    }
};
exports.SessionService = SessionService;
exports.SessionService = SessionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService])
], SessionService);
//# sourceMappingURL=session.service.js.map