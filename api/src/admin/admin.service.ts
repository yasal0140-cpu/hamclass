import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { calculateRate } from '../../../packages/shared/src/analytics-metrics';
import { assertPermission } from '../auth/permissions';

@Injectable()
export default class AdminService {
  constructor(private prisma: PrismaService) {}

  async suspendUser(
    userId: string,
    actorId: string,
    actorRoles: string[],
    reason?: string,
  ) {
    assertPermission(actorRoles, 'users:suspend');
    const moderationReason = reason?.trim() || 'Suspended by moderator';
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
      });
      if (!user) {
        throw new NotFoundException('User not found');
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

  async activateUser(
    userId: string,
    actorId: string,
    actorRoles: string[],
  ) {
    assertPermission(actorRoles, 'users:activate');
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
      });
      if (!user) {
        throw new NotFoundException('User not found');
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

  async setCommissionRate(rate: number, actorRoles: string[]) {
    assertPermission(actorRoles, 'commission:manage');
    // In a production system, this would be stored in a settings table
    // For MVP, we store it as a system setting
    const setting = await this.prisma.settings.upsert({
      where: { key: 'commission_rate' },
      update: { value: String(rate) },
      create: { key: 'commission_rate', value: String(rate) },
    });
    return setting;
  }

  async getAllUsers(actorRoles: string[]) {
    assertPermission(actorRoles, 'users:read');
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

  async disableAd(adId: string, actorId: string, actorRoles: string[]) {
    assertPermission(actorRoles, 'ads:moderate');
    return this.prisma.$transaction(async (transaction) => {
      const ad = await transaction.ad.findUnique({ where: { id: adId } });
      if (!ad) {
        throw new NotFoundException('Ad not found');
      }
      const updated = await transaction.ad.update({
        where: { id: adId },
        data: { status: 'hidden' },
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

  async getReports(actorRoles: string[]) {
    assertPermission(actorRoles, 'reports:read');
    return this.prisma.report.findMany({
      include: {
        reporter: { select: { id: true, name: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllBookings(actorRoles: string[]) {
    assertPermission(actorRoles, 'bookings:read');
    return this.prisma.booking.findMany({
      include: {
        learner: { select: { id: true, name: true, username: true } },
        tutor: { select: { id: true, name: true, username: true } },
        ad: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllPayments(actorRoles: string[]) {
    assertPermission(actorRoles, 'payments:read');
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

  async getPilotMetrics(actorRoles: string[], now = new Date()) {
    assertPermission(actorRoles, 'metrics:read');
    const periodStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const periodEnd = now;
    const period = {
      createdAt: { gte: periodStart, lt: periodEnd },
    };

    const [
      activeAds,
      paidClassPayments,
      ratedPaidClassPayments,
      successfulTransactions,
    ] = await Promise.all([
      this.prisma.ad.count({ where: { status: 'published' } }),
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
          definition:
            'Current count of ads whose status is published.',
        },
        paidClassesRated: {
          numerator: ratedPaidClassPayments,
          denominator: paidClassPayments,
          rate: calculateRate(ratedPaidClassPayments, paidClassPayments),
          definition:
            'Current-month held/released class payments with a linked review divided by held/released class payments.',
        },
        successfulTransactions: {
          value: successfulTransactions,
          definition:
            'Current-month payments currently in held or released status.',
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
}
