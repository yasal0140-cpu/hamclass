import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { calculateRate } from '../../../packages/shared/src/analytics-metrics';
import { assertPermission } from '../auth/permissions';
import ReportService from '../report/report.service';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { treatEmailAsVerified } from '../config/demo-flags';

@Injectable()
export default class AdminService {
  constructor(
    private prisma: PrismaService,
    private reportService: ReportService,
    @Optional() private audit?: AuditService,
    @Optional() private settings?: SettingsService,
  ) {}

  async suspendUser(
    userId: string,
    actorId: string,
    actorRoles: string[],
    reason?: string,
  ) {
    assertPermission(actorRoles, 'users:suspend');
    const moderationReason = reason?.trim() || 'Suspended by moderator';
    const updated = await this.prisma.$transaction(async (transaction) => {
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
    await this.audit?.record({
      actorId,
      action: 'admin.user.suspend',
      targetType: 'user',
      targetId: userId,
      details: JSON.stringify({ reason: moderationReason }),
    });
    return updated;
  }

  async activateUser(userId: string, actorId: string, actorRoles: string[]) {
    assertPermission(actorRoles, 'users:activate');
    const updated = await this.prisma.$transaction(async (transaction) => {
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
    await this.audit?.record({
      actorId,
      action: 'admin.user.activate',
      targetType: 'user',
      targetId: userId,
    });
    return updated;
  }

  async setCommissionRate(
    rate: number,
    actorIdOrRoles: string | string[],
    actorRoles?: string[],
  ) {
    // Backward-compatible call shape: (rate, roles). New callers pass
    // (rate, actorId, roles) so the change can be versioned and audited.
    const actorId = Array.isArray(actorIdOrRoles) ? undefined : actorIdOrRoles;
    const roles = Array.isArray(actorIdOrRoles)
      ? actorIdOrRoles
      : (actorRoles ?? []);
    assertPermission(roles, 'commission:manage');
    if (this.settings && actorId) {
      // Finance settings are versioned and need a second approver. The
      // legacy Settings row is updated only when the version becomes
      // effective, so historical transactions keep their snapshots.
      return this.settings.createChange({
        key: 'commission_rate',
        value: String(rate),
        actorId,
        roles,
      });
    }
    const setting = await this.prisma.settings.upsert({
      where: { key: 'commission_rate' },
      update: { value: String(rate) },
      create: { key: 'commission_rate', value: String(rate) },
    });
    return setting;
  }

  async getAllUsers(actorRoles: string[]) {
    assertPermission(actorRoles, 'users:read');
    const users = await this.prisma.user.findMany({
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
    return users.map((user) => ({
      ...user,
      emailVerified: treatEmailAsVerified(user.emailVerified),
    }));
  }

  async disableAd(adId: string, actorId: string, actorRoles: string[]) {
    assertPermission(actorRoles, 'ads:moderate');
    const updated = await this.prisma.$transaction(async (transaction) => {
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
    await this.audit?.record({
      actorId,
      action: 'moderation.ad.disable',
      targetType: 'ad',
      targetId: adId,
    });
    return updated;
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

  /** Moderation queue: open reports ordered by severity then age. */
  async getModerationQueue(actorRoles: string[]) {
    assertPermission(actorRoles, 'reports:read');
    return this.reportService.getModerationQueue(actorRoles);
  }

  async resolveReport(
    reportId: string,
    actorId: string,
    actorRoles: string[],
    resolutionNote?: string,
  ) {
    assertPermission(actorRoles, 'reports:resolve');
    const updated = await this.reportService.resolve(
      reportId,
      actorId,
      actorRoles,
      resolutionNote,
    );
    await this.prisma.moderationAction.create({
      data: {
        targetType: 'report',
        targetId: reportId,
        action: 'resolved',
        reason: resolutionNote,
        actorId,
      },
    });
    await this.audit?.record({
      actorId,
      action: 'moderation.report.resolve',
      targetType: 'report',
      targetId: reportId,
    });
    return updated;
  }

  async dismissReport(
    reportId: string,
    actorId: string,
    actorRoles: string[],
    resolutionNote?: string,
  ) {
    assertPermission(actorRoles, 'reports:resolve');
    const updated = await this.reportService.dismiss(
      reportId,
      actorId,
      actorRoles,
      resolutionNote,
    );
    await this.prisma.moderationAction.create({
      data: {
        targetType: 'report',
        targetId: reportId,
        action: 'dismissed',
        reason: resolutionNote,
        actorId,
      },
    });
    await this.audit?.record({
      actorId,
      action: 'moderation.report.dismiss',
      targetType: 'report',
      targetId: reportId,
    });
    return updated;
  }

  async getReportHistory(reportId: string, actorRoles: string[]) {
    assertPermission(actorRoles, 'reports:read');
    return this.reportService.getHistory(reportId, actorRoles);
  }

  /**
   * Moderation over reviews. Hiding/removing a review immediately changes the
   * tutor/ad rating aggregates because they are computed from visible reviews
   * at read time.
   */
  async setReviewStatus(
    reviewId: string,
    action: 'hide' | 'restore' | 'remove',
    actorId: string,
    actorRoles: string[],
    reason?: string,
  ) {
    assertPermission(actorRoles, 'reviews:moderate');
    const moderationReason = reason?.trim();
    if (!moderationReason && action !== 'restore') {
      throw new BadRequestException('A moderation reason is required');
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      const review = await transaction.review.findUnique({
        where: { id: reviewId },
      });
      if (!review) {
        throw new NotFoundException('Review not found');
      }
      let data: {
        status: string;
        deletedAt?: Date | null;
        moderationReason?: string | null;
      };
      if (action === 'hide') {
        if (review.status === 'hidden') {
          throw new BadRequestException('Review is already hidden');
        }
        if (review.deletedAt) {
          throw new BadRequestException('Removed reviews cannot be hidden');
        }
        data = { status: 'hidden', moderationReason };
      } else if (action === 'remove') {
        if (review.deletedAt) {
          throw new BadRequestException('Review is already removed');
        }
        data = {
          status: 'removed',
          deletedAt: new Date(),
          moderationReason,
        };
      } else {
        if (!review.deletedAt && review.status === 'visible') {
          throw new BadRequestException('Review is already visible');
        }
        data = {
          status: 'visible',
          deletedAt: null,
          moderationReason: null,
        };
      }
      const updated = await transaction.review.update({
        where: { id: reviewId },
        data,
      });
      await transaction.moderationAction.create({
        data: {
          targetType: 'review',
          targetId: reviewId,
          action,
          reason: moderationReason,
          actorId,
        },
      });
      return updated;
    });
    await this.audit?.record({
      actorId,
      action: `moderation.review.${action}`,
      targetType: 'review',
      targetId: reviewId,
      details: moderationReason
        ? JSON.stringify({ reason: moderationReason })
        : undefined,
    });
    return updated;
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
          definition: 'Current count of ads whose status is published.',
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
