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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGISTRATION_MESSAGE = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const uuid_1 = require("uuid");
const bcrypt = __importStar(require("bcrypt"));
const argon2 = __importStar(require("argon2"));
const email_verification_service_1 = __importDefault(require("../email-verification/email-verification.service"));
const identity_1 = require("./identity");
const fixed_window_limiter_1 = require("../auth/fixed-window-limiter");
exports.REGISTRATION_MESSAGE = 'If registration can proceed, check your email for next steps.';
let UserService = class UserService {
    constructor(prisma, emailVerificationService) {
        this.prisma = prisma;
        this.emailVerificationService = emailVerificationService;
        this.loginLimiter = new fixed_window_limiter_1.FixedWindowLimiter();
    }
    async findByEmail(email) {
        return this.prisma.user.findUnique({ where: { email } });
    }
    async findByUsername(username) {
        return this.prisma.user.findUnique({ where: { username } });
    }
    async findById(id) {
        return this.prisma.user.findUnique({ where: { id } });
    }
    async confirmAdult(userId, adultConfirmed) {
        if (adultConfirmed !== true) {
            throw new common_1.BadRequestException('You must confirm that you are at least 18');
        }
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        return this.prisma.user.update({
            where: { id: userId },
            data: { adultConfirmedAt: user.adultConfirmedAt ?? new Date() },
            select: { id: true, adultConfirmedAt: true },
        });
    }
    async create(data) {
        if (data.adultConfirmed !== true) {
            throw new common_1.BadRequestException('You must confirm that you are at least 18');
        }
        if (!data.termsAccepted || !data.privacyAccepted) {
            throw new common_1.BadRequestException('Terms and Privacy acceptance is required');
        }
        if (!(0, identity_1.isStrongPassword)(data.password)) {
            throw new common_1.BadRequestException('Password must be 12 characters with upper, lower, number, and symbol');
        }
        const email = (0, identity_1.normalizeEmail)(data.email);
        const username = (0, identity_1.normalizeUsername)(data.username);
        if (!(0, identity_1.isValidUsername)(username) || (0, identity_1.isProtectedUsername)(username)) {
            throw new common_1.BadRequestException('Username is unavailable');
        }
        const existing = await this.prisma.user.findFirst({
            where: { OR: [{ email }, { username }] },
        });
        if (existing) {
            return { message: exports.REGISTRATION_MESSAGE };
        }
        let universityName = null;
        if (data.universityId) {
            const university = await this.prisma.university.findUnique({
                where: { id: data.universityId },
                select: { name: true, isActive: true },
            });
            if (!university || !university.isActive) {
                throw new common_1.BadRequestException('Choose an approved university');
            }
            universityName = university.name;
        }
        const hashedPassword = await this.hashPassword(data.password);
        try {
            const user = await this.prisma.$transaction(async (transaction) => {
                const created = await transaction.user.create({
                    data: {
                        id: (0, uuid_1.v4)(),
                        name: data.name.trim(),
                        email,
                        username,
                        university: universityName,
                        universityId: data.universityId,
                        major: data.major,
                        biography: data.biography,
                        adultConfirmedAt: new Date(),
                        passwordHash: hashedPassword,
                        role: 'user',
                    },
                });
                await transaction.consent.createMany({
                    data: [
                        { userId: created.id, policy: 'terms', version: 'terms-v1' },
                        { userId: created.id, policy: 'privacy', version: 'privacy-v1' },
                    ],
                });
                const role = await transaction.role.findUnique({
                    where: { name: 'user' },
                    select: { id: true },
                });
                if (!role) {
                    throw new Error('The default user role has not been seeded');
                }
                await transaction.userRole.create({
                    data: { userId: created.id, roleId: role.id },
                });
                return created;
            });
            await this.emailVerificationService.createVerificationRecord(user.id, user.email);
            return { message: exports.REGISTRATION_MESSAGE };
        }
        catch (error) {
            if (typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 'P2002') {
                return { message: exports.REGISTRATION_MESSAGE };
            }
            throw error;
        }
    }
    async validateUser(password, hashedPassword) {
        if (hashedPassword.startsWith('$argon2')) {
            return argon2.verify(hashedPassword, password);
        }
        const valid = await bcrypt.compare(password, hashedPassword);
        return valid;
    }
    async hashPassword(password) {
        return argon2.hash(password, {
            type: argon2.argon2id,
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1,
        });
    }
    async authenticate(identifier, password, ipAddress = 'unknown') {
        const normalizedEmail = (0, identity_1.normalizeEmail)(identifier);
        const normalizedUsername = (0, identity_1.normalizeUsername)(identifier);
        const identityAllowed = this.loginLimiter.consume(`login:identity:${normalizedEmail}:${normalizedUsername}`, 5, 15 * 60 * 1000);
        const ipAllowed = this.loginLimiter.consume(`login:ip:${ipAddress}`, 20, 15 * 60 * 1000);
        if (!identityAllowed || !ipAllowed) {
            throw new common_1.HttpException('Too many login attempts', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const normalized = (0, identity_1.normalizeEmail)(identifier);
        const user = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { email: normalized },
                    { username: normalizedUsername },
                ],
            },
            include: { userRoles: { include: { role: true } } },
        });
        if (!user ||
            !user.passwordHash ||
            user.status !== 'active' ||
            user.deletedAt ||
            !user.emailVerified ||
            !(await this.validateUser(password, user.passwordHash))) {
            return null;
        }
        if (!user.passwordHash.startsWith('$argon2')) {
            await this.prisma.user.update({
                where: { id: user.id },
                data: { passwordHash: await this.hashPassword(password) },
            });
        }
        this.loginLimiter.clear(`login:identity:${normalizedEmail}:${normalizedUsername}`);
        return user;
    }
};
UserService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        email_verification_service_1.default])
], UserService);
exports.default = UserService;
//# sourceMappingURL=user.service.js.map