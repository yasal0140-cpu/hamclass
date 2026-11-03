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
const prisma_service_1 = require("../prisma/prisma.service");
const analytics_metrics_1 = require("../../../packages/shared/src/analytics-metrics");
const permissions_1 = require("../auth/permissions");
let AdminService = class AdminService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async suspendUser(userId, actorId, actorRoles, reason) {
        (0, permissions_1.assertPermission)(actorRoles, 'users:suspend');
        const moderationReason = reason?.trim() || 'Suspended by moderator';
        return this.prisma.$transaction(async (transaction) => {
            const user = await transaction.user.findUnique({
                where: { id: userId },
            });
            if (!user) {
                throw new common_1.NotFoundException('User not found');
            }
            const updated = await transaction.user.update({
                where: { id: userId },
                data: { status: 'suspended', moderationReason },
            });
            await transaction.session.updateMany({
                where: { userId, revokedAt: null },
                data: { revokedAt: new Date() },
            });
            await transaction.moderationAction.create({
                data: {
                    targetType: 'user',
                    targetId: userId,
                    action: 'suspended',
                    reason: moderationReason,
                    actorId,
                },
            });
            return updated;
        });
    }
    async activateUser(userId, actorId, actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'users:activate');
        return this.prisma.$transaction(async (transaction) => {
            const user = await transaction.user.findUnique({
                where: { id: userId },
            });
            if (!user) {
                throw new common_1.NotFoundException('User not found');
            }
            const updated = await transaction.user.update({
                where: { id: userId },
                data: { status: 'active', moderationReason: null },
            });
            await transaction.moderationAction.create({
                data: {
                    targetType: 'user',
                    targetId: userId,
                    action: 'activated',
                    actorId,
                },
            });
            return updated;
        });
    }
    async setCommissionRate(rate, actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'commission:manage');
        const setting = await this.prisma.settings.upsert({
            where: { key: 'commission_rate' },
            update: { value: String(rate) },
            create: { key: 'commission_rate', value: String(rate) },
        });
        return setting;
    }
    async getAllUsers(actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'users:read');
        return this.prisma.user.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                username: true,
                role: true,
                status: true,
                emailVerified: true,
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async disableAd(adId, actorId, actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'ads:moderate');
        return this.prisma.$transaction(async (transaction) => {
            const ad = await transaction.ad.findUnique({ where: { id: adId } });
            if (!ad) {
                throw new common_1.NotFoundException('Ad not found');
            }
            const updated = await transaction.ad.update({
                where: { id: adId },
                data: { status: 'disabled' },
            });
            await transaction.moderationAction.create({
                data: {
                    targetType: 'ad',
                    targetId: adId,
                    action: 'disabled',
                    actorId,
                },
            });
            return updated;
        });
    }
    async getReports(actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'reports:read');
        return this.prisma.report.findMany({
            include: {
                reporter: { select: { id: true, name: true, username: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async getAllBookings(actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'bookings:read');
        return this.prisma.booking.findMany({
            include: {
                learner: { select: { id: true, name: true, username: true } },
                tutor: { select: { id: true, name: true, username: true } },
                ad: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async getAllPayments(actorRoles) {
        (0, permissions_1.assertPermission)(actorRoles, 'payments:read');
        return this.prisma.payment.findMany({
            include: {
                booking: {
                    include: {
                        learner: { select: { id: true, name: true, username: true } },
                        tutor: { select: { id: true, name: true, username: true } },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async getPilotMetrics(actorRoles, now = new Date()) {
        (0, permissions_1.assertPermission)(actorRoles, 'metrics:read');
        const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        const periodEnd = now;
        const period = {
            createdAt: { gte: periodStart, lt: periodEnd },
        };
        const [activeAds, paidClassPayments, ratedPaidClassPayments, successfulTransactions,] = await Promise.all([
            this.prisma.ad.count({ where: { status: 'active' } }),
            this.prisma.payment.count({
                where: {
                    ...period,
                    type: 'class',
                    status: { in: ['held', 'released'] },
                },
            }),
            this.prisma.payment.count({
                where: {
                    ...period,
                    type: 'class',
                    status: { in: ['held', 'released'] },
                    booking: { is: { review: { isNot: null } } },
                },
            }),
            this.prisma.payment.count({
                where: {
                    ...period,
                    status: { in: ['held', 'released'] },
                },
            }),
        ]);
        return {
            status: 'provisional',
            period: {
                start: periodStart.toISOString(),
                end: periodEnd.toISOString(),
                timezone: 'UTC',
            },
            metrics: {
                activeTutoringAds: {
                    value: activeAds,
                    definition: 'Current count of ads whose status is active.',
                },
                paidClassesRated: {
                    numerator: ratedPaidClassPayments,
                    denominator: paidClassPayments,
                    rate: (0, analytics_metrics_1.calculateRate)(ratedPaidClassPayments, paidClassPayments),
                    definition: 'Current-month held/released class payments with a linked review divided by held/released class payments.',
                },
                successfulTransactions: {
                    value: successfulTransactions,
                    definition: 'Current-month payments currently in held or released status.',
                },
                adViewToRequestConversion: {
                    value: null,
                    status: 'blocked_pending_privacy_review',
                },
                adPostingTime: {
                    value: null,
                    status: 'blocked_pending_privacy_review',
                },
            },
            limitations: [
                'Payment statuses are not independently provider-reconciled by this report.',
                'Counts are current database aggregates, not historical daily snapshots.',
                'Metric owners, baselines, cohort rules, and privacy approval are pending.',
            ],
        };
    }
};
AdminService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminService);
exports.default = AdminService;
//# sourceMappingURL=admin.service.js.map