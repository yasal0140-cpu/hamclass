"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const email_verification_service_1 = __importDefault(require("./email-verification.service"));
const mockPrismaService = {
    emailVerification: {
        updateMany: jest.fn(),
        create: jest.fn(),
        findUnique: jest.fn(),
    },
    user: {
        update: jest.fn(),
        findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
};
describe('EmailVerificationService', () => {
    let service;
    const transaction = {
        emailVerification: { updateMany: jest.fn() },
        user: { update: jest.fn() },
    };
    beforeEach(() => {
        jest.clearAllMocks();
        mockPrismaService.$transaction.mockImplementation((callback) => callback(transaction));
        service = new email_verification_service_1.default(mockPrismaService);
    });
    it('should be defined', () => {
        expect(service).toBeDefined();
    });
    describe('createVerificationRecord', () => {
        it('should create a verification record with token and expiry', async () => {
            mockPrismaService.emailVerification.updateMany.mockResolvedValue({});
            mockPrismaService.emailVerification.create.mockResolvedValue({
                id: 'ev_1',
                userId: 'user_1',
                tokenHash: 'stored-hash',
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            });
            const result = await service.createVerificationRecord('user_1', 'test@example.com');
            expect(result).toBeDefined();
            expect(result.verificationId).toBe('ev_1');
            expect(mockPrismaService.emailVerification.create).toHaveBeenCalledWith({
                data: {
                    userId: 'user_1',
                    tokenHash: expect.any(String),
                    expiresAt: expect.any(Date),
                },
            });
        });
    });
    describe('verifyToken', () => {
        it('should verify a valid token and mark email as verified', async () => {
            const verification = {
                id: 'ev_1',
                tokenHash: (0, crypto_1.createHash)('sha256').update('valid_token').digest('hex'),
                used: false,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                userId: 'user_1',
                user: { id: 'user_1', email: 'test@example.com' },
            };
            mockPrismaService.emailVerification.findUnique.mockResolvedValue(verification);
            transaction.emailVerification.updateMany.mockResolvedValue({ count: 1 });
            const result = await service.verifyToken('valid_token');
            expect(result.message).toBe('Email verified successfully');
            expect(mockPrismaService.emailVerification.findUnique).toHaveBeenCalledWith({
                where: {
                    tokenHash: (0, crypto_1.createHash)('sha256')
                        .update('valid_token')
                        .digest('hex'),
                },
                include: { user: true },
            });
            expect(transaction.emailVerification.updateMany).toHaveBeenCalledWith({
                where: {
                    id: 'ev_1',
                    used: false,
                    expiresAt: { gt: expect.any(Date) },
                },
                data: { used: true },
            });
            expect(transaction.user.update).toHaveBeenCalledWith({
                where: { id: 'user_1' },
                data: { emailVerified: true },
            });
        });
        it('should throw NotFoundException for invalid token', async () => {
            mockPrismaService.emailVerification.findUnique.mockResolvedValue(null);
            await expect(service.verifyToken('invalid_token')).rejects.toThrow(common_1.NotFoundException);
        });
        it('should throw BadRequestException for already used token', async () => {
            const verification = {
                id: 'ev_1',
                token: 'used_token',
                used: true,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                userId: 'user_1',
            };
            mockPrismaService.emailVerification.findUnique.mockResolvedValue(verification);
            await expect(service.verifyToken('used_token')).rejects.toThrow(common_1.BadRequestException);
        });
        it('should throw BadRequestException for expired token', async () => {
            const verification = {
                id: 'ev_1',
                token: 'expired_token',
                used: false,
                expiresAt: new Date(Date.now() - 1000),
                userId: 'user_1',
            };
            mockPrismaService.emailVerification.findUnique.mockResolvedValue(verification);
            await expect(service.verifyToken('expired_token')).rejects.toThrow(common_1.BadRequestException);
        });
    });
    describe('requestResend', () => {
        it('returns the same response when no matching account exists', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue(null);
            await expect(service.requestResend('missing@example.com', '192.0.2.1')).resolves.toEqual({
                message: 'If the account can be verified, a verification email will be sent.',
            });
        });
        it('does not send another token to a verified account', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'user_1',
                emailVerified: true,
            });
            await service.requestResend('test@example.com', '192.0.2.2');
            expect(mockPrismaService.emailVerification.create).not.toHaveBeenCalled();
        });
        it('rate limits repeated resend requests for the same identity', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'user_1',
                email: 'test@example.com',
                emailVerified: false,
                status: 'active',
            });
            mockPrismaService.emailVerification.updateMany.mockResolvedValue({});
            mockPrismaService.emailVerification.create.mockResolvedValue({
                id: 'verification-1',
            });
            for (let attempt = 0; attempt < 4; attempt += 1) {
                await service.requestResend('test@example.com', '192.0.2.3');
            }
            expect(mockPrismaService.emailVerification.create).toHaveBeenCalledTimes(3);
        });
        it('rate limits resend requests by IP address', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue(null);
            for (let attempt = 0; attempt < 11; attempt += 1) {
                await service.requestResend(`user${attempt}@example.com`, '192.0.2.4');
            }
            expect(mockPrismaService.user.findUnique).toHaveBeenCalledTimes(10);
        });
    });
});
//# sourceMappingURL=email-verification.service.spec.js.map