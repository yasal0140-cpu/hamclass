"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const crypto = __importStar(require("crypto"));
const fixed_window_limiter_1 = require("../auth/fixed-window-limiter");
const identity_1 = require("../user/identity");
const RESEND_MESSAGE = 'If the account can be verified, a verification email will be sent.';
const RATE_WINDOW_MS = 15 * 60 * 1000;
let EmailVerificationService = class EmailVerificationService {
    constructor(prisma) {
        this.prisma = prisma;
        this.limiter = new fixed_window_limiter_1.FixedWindowLimiter();
    }
    async createVerificationRecord(userId, email) {
        await this.prisma.emailVerification.updateMany({
            where: { userId, used: false },
            data: { used: true },
        });
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const verification = await this.prisma.emailVerification.create({
            data: {
                userId,
                tokenHash,
                expiresAt,
            },
        });
        const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email?token=${token}`;
        console.log(`📧 Email verification for ${email}: ${verificationUrl}`);
        return { verificationId: verification.id, expiresAt };
    }
    async verifyToken(token) {
        const verification = await this.prisma.emailVerification.findUnique({
            where: {
                tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
            },
            include: { user: true },
        });
        if (!verification) {
            throw new common_1.NotFoundException('Invalid verification token');
        }
        if (verification.used) {
            throw new common_1.BadRequestException('Verification token already used');
        }
        if (verification.expiresAt < new Date()) {
            throw new common_1.BadRequestException('Verification token expired');
        }
        await this.prisma.$transaction(async (transaction) => {
            const consumed = await transaction.emailVerification.updateMany({
                where: {
                    id: verification.id,
                    used: false,
                    expiresAt: { gt: new Date() },
                },
                data: { used: true },
            });
            if (consumed.count !== 1) {
                throw new common_1.BadRequestException('Verification token is no longer valid');
            }
            await transaction.user.update({
                where: { id: verification.userId },
                data: { emailVerified: true },
            });
        });
        return { message: 'Email verified successfully' };
    }
    async requestResend(email, ipAddress = 'unknown') {
        const normalizedEmail = (0, identity_1.normalizeEmail)(email);
        const allowed = this.limiter.consume(`email:${normalizedEmail}`, 3, RATE_WINDOW_MS) &&
            this.limiter.consume(`ip:${ipAddress}`, 10, RATE_WINDOW_MS);
        if (!allowed)
            return { message: RESEND_MESSAGE };
        const user = await this.prisma.user.findUnique({
            where: { email: normalizedEmail },
        });
        if (user && !user.emailVerified && user.status === 'active') {
            await this.createVerificationRecord(user.id, user.email);
        }
        return { message: RESEND_MESSAGE };
    }
};
EmailVerificationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], EmailVerificationService);
exports.default = EmailVerificationService;
//# sourceMappingURL=email-verification.service.js.map