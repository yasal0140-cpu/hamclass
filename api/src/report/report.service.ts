import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { containsProhibitedPublicText } from 'shared';
import { hasPermission } from '../auth/permissions';
import { OutboxService } from '../mail/outbox.service';
import { OpsEventsService } from '../observability/ops-events.service';
import {
  CreateReportDto,
  HIGH_SEVERITY_CATEGORIES,
  REPORT_CATEGORIES,
  REPORT_SLA_HOURS,
  ReportCategory,
  ReportTargetType,
} from './dto/create-report.dto';

export type ReportTargetSnapshot = Record<string, unknown>;

@Injectable()
export default class ReportService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly outbox?: OutboxService,
    @Optional() private readonly ops?: OpsEventsService,
  ) {}

  private async enqueueReportUpdate(
    report: {
      id: string;
      reporterId: string;
      status: string;
      targetType: string;
      resolutionNote: string | null;
    },
    detail: string,
  ) {
    if (!this.outbox) return;
    const reporter = await this.prisma.user.findUnique({
      where: { id: report.reporterId },
      select: { email: true, name: true },
    });
    if (!reporter?.email) return;
    await this.outbox.enqueue({
      template: 'report-update',
      to: reporter.email,
      userId: report.reporterId,
      dedupeKey: `report-update:${report.id}:${report.status}`,
      data: {
        recipientName: reporter.name,
        actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard`,
        actionLabel: 'مشاهده داشبورد',
        status: report.status,
        detail,
        reference: report.id,
        courseTitle: `گزارش ${report.targetType}`,
      },
    });
    this.outbox.kick();
  }

  async create(reporterId: string, dto: CreateReportDto) {
    if (dto.explanation && containsProhibitedPublicText(dto.explanation)) {
      throw new BadRequestException(
        'Contact details and off-platform payment prompts are not allowed',
      );
    }

    const targetSnapshot = await this.buildTargetSnapshot(
      dto.targetType,
      dto.targetId,
    );

    // Duplicate protection: one report per reporter per target. A repeated
    // report for the same target returns the existing record unchanged.
    const existing = await this.prisma.report.findUnique({
      where: {
        reporterId_targetType_targetId: {
          reporterId,
          targetType: dto.targetType,
          targetId: dto.targetId,
        },
      },
    });
    if (existing) {
      return existing;
    }

    const severity = HIGH_SEVERITY_CATEGORIES.includes(dto.category)
      ? 'high'
      : 'normal';

    const created = await this.prisma.report.create({
      data: {
        reporterId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        category: dto.category,
        severity,
        reason: dto.category,
        explanation: dto.explanation,
        targetSnapshot: targetSnapshot as Prisma.InputJsonValue,
        status: 'open',
      },
    });
    await this.ops?.record({
      name: 'support_ticket_opened',
      outcome: 'opened',
      severity: severity === 'high' ? 'warning' : 'info',
    });
    return created;
  }

  private async buildTargetSnapshot(
    targetType: ReportTargetType,
    targetId: string,
  ): Promise<ReportTargetSnapshot> {
    switch (targetType) {
      case 'ad': {
        const ad = await this.prisma.ad.findUnique({
          where: { id: targetId },
          select: { id: true, courseTitle: true, status: true },
        });
        if (!ad) throw new NotFoundException('Reported ad not found');
        return { kind: 'ad', ...ad };
      }
      case 'review': {
        const review = await this.prisma.review.findUnique({
          where: { id: targetId },
          select: { id: true, rating: true, status: true },
        });
        if (!review) throw new NotFoundException('Reported review not found');
        return { kind: 'review', ...review };
      }
      case 'user': {
        const user = await this.prisma.user.findUnique({
          where: { id: targetId },
          select: { id: true, name: true, username: true, status: true },
        });
        if (!user) throw new NotFoundException('Reported user not found');
        return { kind: 'user', ...user };
      }
      case 'resource': {
        const resource = await this.prisma.resource.findUnique({
          where: { id: targetId },
          select: { id: true, title: true, status: true },
        });
        if (!resource)
          throw new NotFoundException('Reported resource not found');
        return { kind: 'resource', ...resource };
      }
      default:
        throw new BadRequestException('Unknown report target type');
    }
  }

  /**
   * Moderation queue: open reports ordered by severity (high first), then
   * oldest first, each annotated with its age and SLA status.
   */
  async getModerationQueue(roles: readonly string[] = []) {
    if (!hasPermission(roles, 'reports:read')) {
      throw new ForbiddenException('Reports permission required');
    }
    const open = await this.prisma.report.findMany({
      where: { status: 'open' },
      orderBy: [{ severity: 'desc' }, { createdAt: 'asc' }],
      include: {
        reporter: { select: { id: true, name: true, username: true } },
      },
    });

    const now = Date.now();
    return {
      generatedAt: new Date(now).toISOString(),
      slaHours: REPORT_SLA_HOURS,
      items: open.map((report) => {
        const ageHours = Math.floor(
          (now - report.createdAt.getTime()) / (1000 * 60 * 60),
        );
        const slaHours = REPORT_SLA_HOURS[report.category as ReportCategory];
        return {
          id: report.id,
          targetType: report.targetType,
          targetId: report.targetId,
          targetSnapshot: report.targetSnapshot,
          category: report.category,
          severity: report.severity,
          status: report.status,
          createdAt: report.createdAt,
          ageHours,
          slaHours,
          slaOverdue: ageHours > slaHours,
          reporter: report.reporter,
        };
      }),
    };
  }

  async resolve(
    reportId: string,
    actorId: string,
    roles: readonly string[],
    resolutionNote?: string,
  ) {
    if (!hasPermission(roles, 'reports:resolve')) {
      throw new ForbiddenException('Reports resolution permission required');
    }
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'open') {
      throw new BadRequestException('Only open reports can be resolved');
    }
    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: 'resolved',
        resolvedAt: new Date(),
        resolvedById: actorId,
        resolutionNote: resolutionNote?.trim() || null,
      },
    });
    await this.enqueueReportUpdate(
      updated,
      'گزارش شما بررسی و به نتیجه رسید. جزئیات در تاریخچه گزارش‌ها قابل مشاهده است.',
    );
    await this.ops?.record({
      name: 'support_ticket_resolved',
      outcome: 'resolved',
      severity: 'info',
    });
    return this.withoutReporter(updated);
  }

  async dismiss(
    reportId: string,
    actorId: string,
    roles: readonly string[],
    resolutionNote?: string,
  ) {
    if (!hasPermission(roles, 'reports:resolve')) {
      throw new ForbiddenException('Reports resolution permission required');
    }
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'open') {
      throw new BadRequestException('Only open reports can be dismissed');
    }
    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: 'dismissed',
        resolvedAt: new Date(),
        resolvedById: actorId,
        resolutionNote: resolutionNote?.trim() || null,
      },
    });
    await this.enqueueReportUpdate(
      updated,
      'گزارش شما بررسی شد و موردی برای اقدام تشخیص داده نشد.',
    );
    await this.ops?.record({
      name: 'support_ticket_dismissed',
      outcome: 'dismissed',
      severity: 'info',
    });
    return this.withoutReporter(updated);
  }

  async getHistory(reportId: string, roles: readonly string[]) {
    if (!hasPermission(roles, 'reports:read')) {
      throw new ForbiddenException('Reports permission required');
    }
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      include: {
        reporter: { select: { id: true, name: true, username: true } },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    const actions = await this.prisma.moderationAction.findMany({
      where: { targetType: 'report', targetId: reportId },
      orderBy: { createdAt: 'asc' },
    });
    return { report, actions };
  }

  async getMyReports(reporterId: string) {
    const reports = await this.prisma.report.findMany({
      where: { reporterId },
      orderBy: { createdAt: 'desc' },
    });
    // Reporter privacy: the list returned to the reporter contains only the
    // reporter's own submissions and never other users' identities.
    return reports.map((report) => ({
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      category: report.category,
      severity: report.severity,
      status: report.status,
      explanation: report.explanation,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
    }));
  }

  /** Admin listing that hides reporter identity from non-moderator viewers. */
  private withoutReporter(report: {
    id: string;
    targetType: string;
    targetId: string;
    category: string;
    severity: string;
    status: string;
    resolvedAt: Date | null;
    resolutionNote: string | null;
    createdAt: Date;
  }) {
    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      category: report.category,
      severity: report.severity,
      status: report.status,
      resolvedAt: report.resolvedAt,
      resolutionNote: report.resolutionNote,
      createdAt: report.createdAt,
    };
  }
}

export { REPORT_CATEGORIES };
