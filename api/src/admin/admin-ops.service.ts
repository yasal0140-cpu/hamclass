import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { assertPermission, hasPermission } from '../auth/permissions';
import { OutboxService } from '../mail/outbox.service';
import { MailService } from '../mail/mail.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { OpsEventsService } from '../observability/ops-events.service';
import { getSupportEmail, treatEmailAsVerified } from '../config/demo-flags';
import PaymentService from '../payment/payment.service';
import {
  isMailTemplateName,
  type MailTemplateName,
} from '../mail/mail.types';

const ELEVATED_ROLES = ['moderator', 'support', 'finance-admin', 'super-admin'];
const EXPORT_ROW_CAP = 1000;

type Actor = { id: string; roles: readonly string[] };

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  return [
    columns.join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')),
  ].join('\n');
}

function dayBounds(input?: string) {
  const base = input ? new Date(input) : new Date();
  if (Number.isNaN(base.getTime())) {
    throw new BadRequestException('Invalid date');
  }
  const start = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()),
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

/**
 * Admin console operations that are not part of the original moderation
 * service: user search/profile/notes/roles, audit browsing, queues, finance
 * read models and capped exports. Every sensitive read/write appends an audit
 * event; the AuditLog table itself rejects UPDATE/DELETE at the DB level.
 */
@Injectable()
export default class AdminOpsService {
  constructor(
    private prisma: PrismaService,
    @Optional() private audit?: AuditService,
    @Optional() private outbox?: OutboxService,
    @Optional() private mail?: MailService,
    @Optional() private analytics?: AnalyticsService,
    @Optional() private opsEvents?: OpsEventsService,
    @Optional() private payments?: PaymentService,
  ) {}

  private async record(
    actorId: string,
    action: string,
    targetType?: string,
    targetId?: string,
    details?: Record<string, unknown>,
  ) {
    await this.audit?.record({
      actorId,
      action,
      targetType,
      targetId,
      details: details ? JSON.stringify(details) : undefined,
    });
  }

  // ---------------------------------------------------------------- users

  async searchUsers(query: string | undefined, limit = 25) {
    const take = Math.min(Math.max(limit, 1), 50);
    const q = query?.trim();
    const users = await this.prisma.user.findMany({
      where: q
        ? {
            OR: [
              { username: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: {
        id: true,
        username: true,
        name: true,
        status: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        userRoles: { select: { role: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return users.map((user) => ({
      ...user,
      emailVerified: treatEmailAsVerified(user.emailVerified),
    }));
  }

  async getUserProfile(userId: string, actor: Actor) {
    assertPermission(actor.roles, 'users:read');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        university: true,
        major: true,
        status: true,
        role: true,
        emailVerified: true,
        adultConfirmedAt: true,
        moderationReason: true,
        createdAt: true,
        updatedAt: true,
        userRoles: { select: { role: { select: { name: true } } } },
        _count: {
          select: {
            ads: true,
            learnerBookings: true,
            tutorBookings: true,
            paymentsCreated: true,
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const [notes, moderation] = await Promise.all([
      this.prisma.userNote.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          author: { select: { id: true, username: true, name: true } },
        },
      }),
      this.prisma.moderationAction.findMany({
        where: { targetType: 'user', targetId: userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          actor: { select: { id: true, username: true, name: true } },
        },
      }),
    ]);
    await this.record(actor.id, 'admin.user.view', 'user', userId);
    return {
      user: {
        ...user,
        emailVerified: treatEmailAsVerified(user.emailVerified),
      },
      notes,
      moderation,
    };
  }

  async listUserNotes(userId: string, actor: Actor) {
    assertPermission(actor.roles, 'users:read');
    const notes = await this.prisma.userNote.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { author: { select: { id: true, username: true, name: true } } },
    });
    await this.record(actor.id, 'admin.user.notes.view', 'user', userId);
    return notes;
  }

  async addUserNote(userId: string, body: string, actor: Actor) {
    assertPermission(actor.roles, 'users:note');
    const text = body?.trim();
    if (!text || text.length > 4000) {
      throw new BadRequestException('Note must be 1-4000 characters');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('User not found');
    const note = await this.prisma.userNote.create({
      data: { userId, authorId: actor.id, body: text },
      include: { author: { select: { id: true, username: true, name: true } } },
    });
    await this.record(actor.id, 'admin.user.note', 'user', userId, {
      noteId: note.id,
    });
    return note;
  }

  async changeUserRole(userId: string, roleName: string, actor: Actor) {
    assertPermission(actor.roles, 'roles:manage');
    if (!ELEVATED_ROLES.includes(roleName)) {
      throw new BadRequestException('Role is not assignable');
    }
    if (userId === actor.id) {
      throw new BadRequestException('You cannot change your own admin role');
    }
    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });
    if (!role) throw new NotFoundException('Role not found');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const previous = await this.prisma.userRole.findMany({
      where: { userId },
      select: { role: { select: { name: true } } },
    });
    await this.prisma.$transaction(async (transaction) => {
      await transaction.userRole.deleteMany({
        where: {
          userId,
          role: { name: { in: ELEVATED_ROLES } },
        },
      });
      await transaction.userRole.create({ data: { userId, roleId: role.id } });
    });
    await this.record(actor.id, 'admin.role.change', 'user', userId, {
      from: previous.map((item) => item.role.name),
      to: roleName,
    });
    return { userId, role: roleName };
  }

  async listAudit(actor: Actor, options: { limit?: number; action?: string }) {
    assertPermission(actor.roles, 'audit:read');
    const take = Math.min(Math.max(options.limit ?? 100, 1), 200);
    const events = await this.prisma.auditLog.findMany({
      where: options.action ? { action: options.action } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      include: { user: { select: { id: true, username: true, name: true } } },
    });
    await this.record(actor.id, 'admin.audit.view', undefined, undefined, {
      action: options.action,
    });
    return events;
  }

  // --------------------------------------------------------------- queues

  async getAdQueue() {
    return this.prisma.ad.findMany({
      where: { status: { in: ['draft', 'hidden', 'rejected'] } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, username: true, name: true } },
        _count: { select: { reviews: true, bookings: true } },
      },
    });
  }

  async getResourceQueue() {
    return this.prisma.resource.findMany({
      where: { status: { in: ['draft', 'hidden', 'rejected'] } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        seller: { select: { id: true, username: true, name: true } },
        _count: { select: { resourceOrders: true } },
      },
    });
  }

  async getReviewQueue() {
    return this.prisma.review.findMany({
      where: { OR: [{ status: 'hidden' }, { deletedAt: { not: null } }] },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        tutor: { select: { id: true, username: true, name: true } },
        ad: { select: { id: true, courseTitle: true } },
      },
    });
  }

  // -------------------------------------------------------------- finance

  private assertFinance(actor: Actor) {
    assertPermission(actor.roles, 'finance:read');
  }

  async getFinanceSummary(actor: Actor) {
    this.assertFinance(actor);
    const [paymentsByStatus, payoutsByStatus, accounts, refundsTotal] =
      await Promise.all([
        this.prisma.payment.groupBy({
          by: ['status'],
          _sum: { amount: true, commission: true, tutorShare: true },
          _count: { _all: true },
        }),
        this.prisma.payoutRequest.groupBy({
          by: ['status'],
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.ledgerAccount.findMany({
          select: {
            code: true,
            type: true,
            entries: { select: { debit: true, credit: true } },
          },
        }),
        this.prisma.financialTransaction.aggregate({
          where: { type: { contains: 'refund' } },
          _sum: { amount: true },
          _count: { _all: true },
        }),
      ]);
    await this.record(actor.id, 'admin.finance.summary.view');
    return {
      paymentsByStatus,
      payoutsByStatus,
      balances: accounts.map((account) => {
        const debits = account.entries.reduce((sum, p) => sum + p.debit, 0);
        const credits = account.entries.reduce((sum, p) => sum + p.credit, 0);
        return {
          code: account.code,
          type: account.type,
          debits,
          credits,
          balance: debits - credits,
        };
      }),
      refunds: {
        count: refundsTotal._count._all,
        amount: refundsTotal._sum.amount ?? 0,
      },
    };
  }

  async getTransactions(actor: Actor, page = 1, limit = 25) {
    this.assertFinance(actor);
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const [data, total] = await Promise.all([
      this.prisma.financialTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          payment: {
            select: {
              id: true,
              type: true,
              status: true,
              amount: true,
              commission: true,
              provider: true,
            },
          },
        },
      }),
      this.prisma.financialTransaction.count(),
    ]);
    await this.record(actor.id, 'admin.finance.transactions.view', undefined, undefined, {
      page: Math.max(page, 1),
      total,
    });
    return { data, total, page: Math.max(page, 1), limit: take };
  }

  async getLedger(actor: Actor, page = 1, limit = 25) {
    this.assertFinance(actor);
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const [data, total] = await Promise.all([
      this.prisma.ledgerTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          entries: {
            include: {
              account: { select: { code: true, type: true } },
            },
          },
        },
      }),
      this.prisma.ledgerTransaction.count(),
    ]);
    await this.record(actor.id, 'admin.finance.ledger.view', undefined, undefined, {
      page: Math.max(page, 1),
      total,
    });
    return { data, total, page: Math.max(page, 1), limit: take };
  }

  async getReconciliation(actor: Actor, dateInput?: string) {
    this.assertFinance(actor);
    const { start, end } = dayBounds(dateInput);
    const [providerAgg, ledgerAgg] = await Promise.all([
      this.prisma.financialTransaction.aggregate({
        where: {
          createdAt: { gte: start, lt: end },
          type: { in: ['payment', 'callback', 'callback_processed'] },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.ledgerPosting.aggregate({
        where: {
          createdAt: { gte: start, lt: end },
          account: { code: 'provider_clearing' },
        },
        _sum: { debit: true, credit: true },
        _count: { _all: true },
      }),
    ]);
    const providerTotal = providerAgg._sum.amount ?? 0;
    const ledgerTotal = (ledgerAgg._sum.debit ?? 0) - (ledgerAgg._sum.credit ?? 0);
    const variance = providerTotal - ledgerTotal;
    await this.record(actor.id, 'admin.finance.reconciliation.view', undefined, undefined, {
      date: start.toISOString().slice(0, 10),
      variance,
    });
    return {
      date: start.toISOString().slice(0, 10),
      provider: { total: providerTotal, records: providerAgg._count._all },
      ledger: { total: ledgerTotal, records: ledgerAgg._count._all },
      variance,
      status: variance === 0 ? 'balanced' : 'variance',
      note: 'Mock provider records only. Production must import settlement files before treating this as a reconciliation.',
    };
  }

  async getDisputes(actor: Actor) {
    this.assertFinance(actor);
    const reports = await this.prisma.report.findMany({
      where: {
        OR: [
          { category: 'fraud' },
          { category: 'copyright' },
          { severity: 'high' },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        reporter: { select: { id: true, username: true } },
      },
    });
    await this.record(actor.id, 'admin.finance.disputes.view');
    return reports;
  }

  async getRefunds(actor: Actor) {
    this.assertFinance(actor);
    const [payments, transactions] = await Promise.all([
      this.prisma.payment.findMany({
        where: { status: 'refunded' },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        select: {
          id: true,
          type: true,
          amount: true,
          commission: true,
          tutorShare: true,
          status: true,
          updatedAt: true,
        },
      }),
      this.prisma.financialTransaction.findMany({
        where: { type: { contains: 'refund' } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    await this.record(actor.id, 'admin.finance.refunds.view');
    return { payments, transactions };
  }

  async getPayouts(actor: Actor) {
    this.assertFinance(actor);
    const payouts = await this.prisma.payoutRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, username: true } },
        payoutAccount: {
          select: { id: true, provider: true, status: true },
        },
      },
    });
    await this.record(actor.id, 'admin.finance.payouts.view');
    return payouts;
  }

  async getManualCardPayments(actor: Actor) {
    this.assertFinance(actor);
    const payments = await this.prisma.payment.findMany({
      where: { provider: 'manual_card' },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        type: true,
        amount: true,
        commission: true,
        tutorShare: true,
        status: true,
        provider: true,
        providerRef: true,
        trackingCode: true,
        bookingId: true,
        createdAt: true,
        updatedAt: true,
        booking: {
          select: {
            id: true,
            status: true,
            startTime: true,
            endTime: true,
            learner: { select: { id: true, username: true, name: true } },
            tutor: { select: { id: true, username: true, name: true } },
            ad: { select: { id: true, courseTitle: true } },
          },
        },
      },
    });
    await this.record(actor.id, 'admin.finance.manual_card.view');
    return payments;
  }

  async confirmManualCardPayment(paymentId: string, actor: Actor) {
    assertPermission(actor.roles, 'payouts:manage');
    if (!this.payments) throw new BadRequestException('Payments are unavailable');
    const result = await this.payments.confirmManualCardPayment(
      paymentId,
      actor.id,
      actor.roles,
    );
    await this.record(actor.id, 'admin.finance.manual_card.confirm', 'payment', paymentId, {
      status: result?.status,
    });
    return result;
  }

  async rejectManualCardPayment(
    paymentId: string,
    reason: string | undefined,
    actor: Actor,
  ) {
    assertPermission(actor.roles, 'payouts:manage');
    if (!this.payments) throw new BadRequestException('Payments are unavailable');
    const result = await this.payments.rejectManualCardPayment(
      paymentId,
      actor.id,
      actor.roles,
      reason,
    );
    await this.record(actor.id, 'admin.finance.manual_card.reject', 'payment', paymentId, {
      reason: reason?.trim() || null,
      status: result?.status,
    });
    return result;
  }

  // --------------------------------------------------------------- exports

  async export(type: string, actor: Actor) {
    const config: Record<
      string,
      { permission: 'exports:finance' | 'exports:all'; columns: string[] }
    > = {
      users: {
        permission: 'exports:all',
        columns: ['id', 'username', 'status', 'createdAt'],
      },
      payments: {
        permission: 'exports:finance',
        columns: ['id', 'type', 'amount', 'status', 'createdAt'],
      },
      payouts: {
        permission: 'exports:finance',
        columns: ['id', 'amount', 'status', 'createdAt'],
      },
      audit: {
        permission: 'exports:all',
        columns: ['id', 'action', 'targetType', 'createdAt'],
      },
    };
    const selected = config[type];
    if (!selected) throw new BadRequestException('Unknown export type');
    if (!hasPermission(actor.roles, selected.permission)) {
      throw new ForbiddenException('You do not have permission for this export');
    }

    let rows: Record<string, unknown>[] = [];
    if (type === 'users') {
      rows = await this.prisma.user.findMany({
        select: { id: true, username: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: EXPORT_ROW_CAP,
      });
    } else if (type === 'payments') {
      rows = await this.prisma.payment.findMany({
        select: {
          id: true,
          type: true,
          amount: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: EXPORT_ROW_CAP,
      });
    } else if (type === 'payouts') {
      rows = await this.prisma.payoutRequest.findMany({
        select: { id: true, amount: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: EXPORT_ROW_CAP,
      });
    } else {
      rows = await this.prisma.auditLog.findMany({
        select: { id: true, action: true, targetType: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: EXPORT_ROW_CAP,
      });
    }

    await this.record(actor.id, `admin.export.${type}`, undefined, undefined, {
      rowCount: rows.length,
      cap: EXPORT_ROW_CAP,
    });
    return {
      filename: `${type}-export.csv`,
      rowCount: rows.length,
      cap: EXPORT_ROW_CAP,
      csv: toCsv(rows as Record<string, unknown>[], selected.columns),
    };
  }

  // ---------------------------------------------------------- university

  async addAlias(
    universityId: string,
    name: string,
    actor: Actor,
  ) {
    assertPermission(actor.roles, 'universities:manage');
    const { normalizeUniversityName } = await import(
      '../university/university-normalization'
    );
    const trimmed = name?.trim();
    if (!trimmed || trimmed.length < 2 || trimmed.length > 255) {
      throw new BadRequestException('Alias must be 2-255 characters');
    }
    const university = await this.prisma.university.findUnique({
      where: { id: universityId },
      select: { id: true },
    });
    if (!university) throw new NotFoundException('University not found');
    const normalizedName = normalizeUniversityName(trimmed);
    const existing = await this.prisma.universityAlias.findUnique({
      where: { normalizedName },
    });
    if (existing) {
      throw new BadRequestException('University name or alias already exists');
    }
    const alias = await this.prisma.universityAlias.create({
      data: { universityId, name: trimmed, normalizedName },
    });
    await this.record(actor.id, 'university.alias.add', 'university', universityId, {
      alias: trimmed,
    });
    return alias;
  }

  async removeAlias(aliasId: string, actor: Actor) {
    assertPermission(actor.roles, 'universities:manage');
    const alias = await this.prisma.universityAlias.findUnique({
      where: { id: aliasId },
    });
    if (!alias) throw new NotFoundException('Alias not found');
    await this.prisma.universityAlias.delete({ where: { id: aliasId } });
    await this.record(
      actor.id,
      'university.alias.remove',
      'university',
      alias.universityId,
      { alias: alias.name },
    );
    return { removed: true };
  }

  // --------------------------------------------------------------- email

  async getAnalyticsFunnel(actor: Actor, days = 30) {
    assertPermission(actor.roles, 'analytics:read');
    if (!this.analytics) {
      throw new BadRequestException('Analytics is unavailable');
    }
    const result = await this.analytics.funnel(days);
    await this.record(actor.id, 'analytics.funnel.view', 'analytics');
    return result;
  }

  async getOperationalOutcomes(actor: Actor, days = 7) {
    assertPermission(actor.roles, 'ops:read');
    if (!this.opsEvents) {
      throw new BadRequestException('Operational analytics is unavailable');
    }
    const result = await this.opsEvents.summary(days);
    await this.record(actor.id, 'ops.outcomes.view', 'ops');
    return result;
  }

  async getOutbox(actor: Actor, status?: string, limit = 50) {
    assertPermission(actor.roles, 'email:manage');
    if (!this.outbox) throw new BadRequestException('Outbox is unavailable');
    const [stats, messages, suppressions] = await Promise.all([
      this.outbox.stats(),
      this.outbox.list({ status, limit }),
      this.outbox.listSuppressions(25),
    ]);
    await this.record(actor.id, 'email.outbox.view', 'outbox', undefined, {
      status: status || 'all',
    });
    return { stats, messages, suppressions };
  }

  async processOutbox(actor: Actor) {
    assertPermission(actor.roles, 'email:manage');
    if (!this.outbox) throw new BadRequestException('Outbox is unavailable');
    const result = await this.outbox.drain();
    await this.record(actor.id, 'email.outbox.process', 'outbox', undefined, result);
    return result;
  }

  async retryOutboxMessage(id: string, actor: Actor) {
    assertPermission(actor.roles, 'email:manage');
    if (!this.outbox) throw new BadRequestException('Outbox is unavailable');
    const result = await this.outbox.retry(id);
    await this.record(actor.id, 'email.outbox.retry', 'outbox', id);
    return result;
  }

  async listEmailTemplates(actor: Actor) {
    assertPermission(actor.roles, 'email:manage');
    if (!this.mail) throw new BadRequestException('Mail is unavailable');
    return this.mail.listTemplates();
  }

  async previewEmail(template: string, actor: Actor) {    assertPermission(actor.roles, 'email:manage');
    if (!this.mail) throw new BadRequestException('Mail is unavailable');
    if (!isMailTemplateName(template)) {
      throw new BadRequestException('Unknown email template');
    }
    await this.record(actor.id, 'email.template.preview', 'email-template', undefined, {
      template,
    });
    return this.mail.preview(template as MailTemplateName, {
      recipientName: 'کاربر نمونه',
      actionUrl: 'https://hamclass.example/dashboard',
      actionLabel: 'مشاهده در داشبورد',
      courseTitle: 'ریاضی عمومی ۱',
      resourceTitle: 'جزوه فصل سوم',
      counterpartName: 'علی رضایی',
      status: 'accepted',
      detail: 'این یک پیش‌نمایش با داده نمونه است.',
      reference: 'PREVIEW-1',
      startTime: new Date(),
      amountRials: 1_200_000,
      refundRials: 600_000,
      supportEmail: getSupportEmail(),
    });
  }
}

export { ELEVATED_ROLES };
