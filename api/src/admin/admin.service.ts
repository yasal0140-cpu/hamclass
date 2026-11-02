import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { calculateRate } from '../../../packages/shared/src/analytics-metrics';

@Injectable()
export default class AdminService {
  constructor(private prisma: PrismaService) {}

  async suspendUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: { role: 'suspended' },
    });
  }

  async activateUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: { role: 'user' },
    });
  }

  async setCommissionRate(rate: number) {
    // In a production system, this would be stored in a settings table
    // For MVP, we store it as a system setting
    const setting = await this.prisma.settings.upsert({
      where: { key: 'commission_rate' },
      update: { value: String(rate) },
      create: { key: 'commission_rate', value: String(rate) },
    });
    return setting;
  }

  async getAllUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        emailVerified: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async disableAd(adId: string) {
    const ad = await this.prisma.ad.findUnique({ where: { id: adId } });
    if (!ad) {
      throw new NotFoundException('Ad not found');
    }
    return this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'disabled' },
    });
  }

  async getReports() {
    return this.prisma.report.findMany({
      include: {
        reporter: { select: { id: true, name: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllBookings() {
    return this.prisma.booking.findMany({
      include: {
        learner: { select: { id: true, name: true, username: true } },
        tutor: { select: { id: true, name: true, username: true } },
        ad: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllPayments() {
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

  async getPilotMetrics(now = new Date()) {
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
