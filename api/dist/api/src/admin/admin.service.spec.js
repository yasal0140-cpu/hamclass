"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const admin_service_1 = __importDefault(require("./admin.service"));
const common_1 = require("@nestjs/common");
const mockPrismaService = {
    ad: { count: jest.fn() },
    payment: { count: jest.fn() },
    $transaction: jest.fn(),
};
const transaction = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    ad: { findUnique: jest.fn(), update: jest.fn() },
    moderationAction: { create: jest.fn() },
    session: { updateMany: jest.fn() },
};
describe('AdminService pilot metrics', () => {
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        mockPrismaService.$transaction.mockImplementation(async (callback) => callback(transaction));
        transaction.user.findUnique.mockResolvedValue({ id: 'target-user' });
        transaction.user.update.mockResolvedValue({ id: 'target-user' });
        transaction.moderationAction.create.mockResolvedValue({ id: 'action-1' });
        service = new admin_service_1.default(mockPrismaService);
    });
    it('returns only aggregate counts for the current UTC month', async () => {
        const now = new Date('2026-03-15T12:30:00.000Z');
        mockPrismaService.ad.count.mockResolvedValue(7);
        mockPrismaService.payment.count
            .mockResolvedValueOnce(3)
            .mockResolvedValueOnce(2)
            .mockResolvedValueOnce(5);
        const result = await service.getPilotMetrics(['finance-admin'], now);
        expect(result).toMatchObject({
            status: 'provisional',
            period: {
                start: '2026-03-01T00:00:00.000Z',
                end: '2026-03-15T12:30:00.000Z',
                timezone: 'UTC',
            },
            metrics: {
                activeTutoringAds: { value: 7 },
                paidClassesRated: { numerator: 2, denominator: 3, rate: 2 / 3 },
                successfulTransactions: { value: 5 },
                adViewToRequestConversion: {
                    value: null,
                    status: 'blocked_pending_privacy_review',
                },
                adPostingTime: {
                    value: null,
                    status: 'blocked_pending_privacy_review',
                },
            },
        });
        expect(JSON.stringify(result)).not.toMatch(/email|userId|paymentId|providerRef/i);
        expect(mockPrismaService.ad.count).toHaveBeenCalledWith({
            where: { status: 'active' },
        });
        expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(1, {
            where: {
                createdAt: {
                    gte: new Date('2026-03-01T00:00:00.000Z'),
                    lt: now,
                },
                type: 'class',
                status: { in: ['held', 'released'] },
            },
        });
        expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(2, {
            where: {
                createdAt: {
                    gte: new Date('2026-03-01T00:00:00.000Z'),
                    lt: now,
                },
                type: 'class',
                status: { in: ['held', 'released'] },
                booking: { is: { review: { isNot: null } } },
            },
        });
        expect(mockPrismaService.payment.count).toHaveBeenNthCalledWith(3, {
            where: {
                createdAt: {
                    gte: new Date('2026-03-01T00:00:00.000Z'),
                    lt: now,
                },
                status: { in: ['held', 'released'] },
            },
        });
    });
    it('returns a null rating rate when there are no eligible class payments', async () => {
        mockPrismaService.ad.count.mockResolvedValue(0);
        mockPrismaService.payment.count.mockResolvedValue(0);
        const result = await service.getPilotMetrics(['finance-admin'], new Date('2026-03-15T12:30:00.000Z'));
        expect(result.metrics.paidClassesRated).toMatchObject({
            numerator: 0,
            denominator: 0,
            rate: null,
        });
    });
    it('surfaces database errors instead of returning partial metrics', async () => {
        const databaseError = new Error('Database unavailable');
        mockPrismaService.ad.count.mockRejectedValue(databaseError);
        mockPrismaService.payment.count.mockResolvedValue(0);
        await expect(service.getPilotMetrics(['finance-admin'], new Date('2026-03-15T12:30:00.000Z'))).rejects.toBe(databaseError);
    });
    it('rechecks elevated permissions inside service methods', async () => {
        await expect(service.suspendUser('target-user', 'actor-user', ['user'])).rejects.toThrow(common_1.ForbiddenException);
        await expect(service.setCommissionRate(1500, ['moderator'])).rejects.toThrow(common_1.ForbiddenException);
    });
    it('changes account status and appends moderation evidence transactionally', async () => {
        await service.suspendUser('target-user', 'moderator-1', ['moderator'], 'Repeated spam');
        expect(transaction.user.update).toHaveBeenCalledWith({
            where: { id: 'target-user' },
            data: { status: 'suspended', moderationReason: 'Repeated spam' },
        });
        expect(transaction.moderationAction.create).toHaveBeenCalledWith({
            data: {
                targetType: 'user',
                targetId: 'target-user',
                action: 'suspended',
                reason: 'Repeated spam',
                actorId: 'moderator-1',
            },
        });
        expect(transaction.session.updateMany).toHaveBeenCalledWith({
            where: { userId: 'target-user', revokedAt: null },
            data: { revokedAt: expect.any(Date) },
        });
    });
});
//# sourceMappingURL=admin.service.spec.js.map