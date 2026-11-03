"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const password_reset_service_1 = require("./password-reset.service");
describe('PasswordResetService', () => {
    const transaction = {
        passwordReset: { updateMany: jest.fn(), create: jest.fn() },
        user: { update: jest.fn() },
        session: { updateMany: jest.fn() },
    };
    const prisma = {
        user: { findUnique: jest.fn() },
        passwordReset: { findUnique: jest.fn() },
        $transaction: jest.fn(),
    };
    const users = { hashPassword: jest.fn() };
    let service;
    let log;
    beforeEach(() => {
        jest.clearAllMocks();
        prisma.$transaction.mockImplementation(async (callback) => callback(transaction));
        transaction.passwordReset.updateMany.mockResolvedValue({ count: 1 });
        users.hashPassword.mockResolvedValue('$argon2id$replacement-hash');
        log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
        service = new password_reset_service_1.PasswordResetService(prisma, users);
    });
    afterEach(() => {
        log.mockRestore();
    });
    it('returns the same reset response when the account does not exist', async () => {
        prisma.user.findUnique.mockResolvedValue(null);
        await expect(service.requestReset('missing@example.com', '192.0.2.1')).resolves.toEqual({
            message: 'If an active account matches that email, password reset instructions will be sent.',
        });
        expect(prisma.passwordReset.findUnique).not.toHaveBeenCalled();
    });
    it('stores only a hash for a rate-limited one-hour reset link', async () => {
        prisma.user.findUnique.mockResolvedValue({
            id: 'user-1',
            email: 'person@example.com',
            emailVerified: true,
            status: 'active',
            deletedAt: null,
        });
        transaction.passwordReset.create.mockResolvedValue({ id: 'reset-1' });
        await service.requestReset(' PERSON@example.com ', '192.0.2.2');
        const create = transaction.passwordReset.create.mock.calls[0][0];
        expect(create.data).toEqual({
            userId: 'user-1',
            tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
            expiresAt: expect.any(Date),
        });
        expect(create.data.tokenHash).not.toContain('person@example.com');
        expect(create.data.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * 60 * 1000);
        expect(create.data.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 60 * 60 * 1000);
        expect(log).toHaveBeenCalledWith(expect.stringContaining('Password reset instructions for person@example.com:'));
    });
    it('updates the password, consumes the token, revokes sessions, and logs a security notice', async () => {
        const token = 'a'.repeat(64);
        prisma.passwordReset.findUnique.mockResolvedValue({
            id: 'reset-1',
            userId: 'user-1',
            used: false,
            expiresAt: new Date(Date.now() + 60_000),
            user: {
                id: 'user-1',
                email: 'person@example.com',
                status: 'active',
                deletedAt: null,
            },
        });
        await expect(service.resetPassword(token, 'StrongPassword123!')).resolves.toEqual({
            message: 'Password has been updated. Please sign in again.',
        });
        expect(prisma.passwordReset.findUnique).toHaveBeenCalledWith({
            where: {
                tokenHash: (0, crypto_1.createHash)('sha256').update(token).digest('hex'),
            },
            include: { user: true },
        });
        expect(transaction.passwordReset.updateMany).toHaveBeenCalledWith({
            where: {
                id: 'reset-1',
                used: false,
                expiresAt: { gt: expect.any(Date) },
            },
            data: { used: true },
        });
        expect(transaction.user.update).toHaveBeenCalledWith({
            where: { id: 'user-1' },
            data: { passwordHash: '$argon2id$replacement-hash' },
        });
        expect(transaction.session.updateMany).toHaveBeenCalledWith({
            where: { userId: 'user-1', revokedAt: null },
            data: { revokedAt: expect.any(Date) },
        });
        expect(log).toHaveBeenCalledWith('Password changed notification for person@example.com');
    });
    it('rejects a token that was already used or expired', async () => {
        prisma.passwordReset.findUnique.mockResolvedValue({
            id: 'reset-1',
            userId: 'user-1',
            used: true,
            expiresAt: new Date(Date.now() + 60_000),
            user: { status: 'active', deletedAt: null },
        });
        await expect(service.resetPassword('a'.repeat(64), 'StrongPassword123!')).rejects.toThrow(common_1.BadRequestException);
        expect(users.hashPassword).not.toHaveBeenCalled();
        prisma.passwordReset.findUnique.mockResolvedValue({
            id: 'reset-1',
            userId: 'user-1',
            used: false,
            expiresAt: new Date(Date.now() - 1000),
            user: { status: 'active', deletedAt: null },
        });
        await expect(service.resetPassword('b'.repeat(64), 'StrongPassword123!')).rejects.toThrow(common_1.BadRequestException);
        expect(users.hashPassword).not.toHaveBeenCalled();
    });
    it('does not update the password if another request consumed the token', async () => {
        prisma.passwordReset.findUnique.mockResolvedValue({
            id: 'reset-1',
            userId: 'user-1',
            used: false,
            expiresAt: new Date(Date.now() + 60_000),
            user: {
                email: 'person@example.com',
                status: 'active',
                deletedAt: null,
            },
        });
        transaction.passwordReset.updateMany.mockResolvedValue({ count: 0 });
        await expect(service.resetPassword('a'.repeat(64), 'StrongPassword123!')).rejects.toThrow(common_1.BadRequestException);
        expect(transaction.user.update).not.toHaveBeenCalled();
        expect(transaction.session.updateMany).not.toHaveBeenCalled();
    });
});
//# sourceMappingURL=password-reset.service.spec.js.map