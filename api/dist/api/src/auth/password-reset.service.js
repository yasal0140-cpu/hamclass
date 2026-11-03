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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PasswordResetService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const user_service_1 = __importDefault(require("../user/user.service"));
const identity_1 = require("../user/identity");
const fixed_window_limiter_1 = require("./fixed-window-limiter");
const RESET_MESSAGE = 'If an active account matches that email, password reset instructions will be sent.';
const RESET_TTL_MS = 60 * 60 * 1000;
function hashToken(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
let PasswordResetService = class PasswordResetService {
    constructor(prisma, users) {
        this.prisma = prisma;
        this.users = users;
        this.limiter = new fixed_window_limiter_1.FixedWindowLimiter();
    }
    async requestReset(email, ipAddress = 'unknown') {
        const normalizedEmail = (0, identity_1.normalizeEmail)(email);
        const identityAllowed = this.limiter.consume(`reset:email:${normalizedEmail}`, 3, 15 * 60 * 1000);
        const ipAllowed = this.limiter.consume(`reset:ip:${ipAddress}`, 10, 15 * 60 * 1000);
        if (!identityAllowed || !ipAllowed)
            return { message: RESET_MESSAGE };
        const user = await this.prisma.user.findUnique({
            where: { email: normalizedEmail },
        });
        if (!user ||
            user.status !== 'active' ||
            user.deletedAt ||
            !user.emailVerified) {
            return { message: RESET_MESSAGE };
        }
        const token = (0, crypto_1.randomBytes)(32).toString('hex');
        const tokenHash = hashToken(token);
        const expiresAt = new Date(Date.now() + RESET_TTL_MS);
        await this.prisma.$transaction(async (transaction) => {
            await transaction.passwordReset.updateMany({
                where: { userId: user.id, used: false },
                data: { used: true },
            });
            await transaction.passwordReset.create({
                data: { userId: user.id, tokenHash, expiresAt },
            });
        });
        const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${token}`;
        console.log(`Password reset instructions for ${user.email}: ${resetUrl}`);
        return { message: RESET_MESSAGE };
    }
    async resetPassword(token, password) {
        if (!(0, identity_1.isStrongPassword)(password)) {
            throw new common_1.BadRequestException('Password must be 12 characters with upper, lower, number, and symbol');
        }
        const reset = await this.prisma.passwordReset.findUnique({
            where: { tokenHash: hashToken(token) },
            include: { user: true },
        });
        if (!reset || reset.used) {
            throw new common_1.BadRequestException('Password reset token is invalid');
        }
        if (reset.expiresAt <= new Date()) {
            throw new common_1.BadRequestException('Password reset token has expired');
        }
        if (reset.user.status !== 'active' ||
            reset.user.deletedAt) {
            throw new common_1.BadRequestException('Account is not active');
        }
        const passwordHash = await this.users.hashPassword(password);
        const now = new Date();
        await this.prisma.$transaction(async (transaction) => {
            const consumed = await transaction.passwordReset.updateMany({
                where: {
                    id: reset.id,
                    used: false,
                    expiresAt: { gt: now },
                },
                data: { used: true },
            });
            if (consumed.count !== 1) {
                throw new common_1.BadRequestException('Password reset token is invalid');
            }
            await transaction.user.update({
                where: { id: reset.userId },
                data: { passwordHash },
            });
            await transaction.session.updateMany({
                where: { userId: reset.userId, revokedAt: null },
                data: { revokedAt: now },
            });
        });
        console.log(`Password changed notification for ${reset.user.email}`);
        return { message: 'Password has been updated. Please sign in again.' };
    }
};
exports.PasswordResetService = PasswordResetService;
exports.PasswordResetService = PasswordResetService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        user_service_1.default])
], PasswordResetService);
//# sourceMappingURL=password-reset.service.js.map