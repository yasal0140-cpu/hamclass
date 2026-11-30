import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from './mail.service';
import {
  getMailTemplateMeta,
  isMailTemplateName,
  type MailTemplateData,
  type MailTemplateName,
} from './mail.types';
import { maskEmail, normalizeRecipient } from './recipient';
import {
  createUnsubscribeToken,
} from './unsubscribe-token';

export { maskEmail, normalizeRecipient } from './recipient';

type OutboxDb = Pick<
  Prisma.TransactionClient,
  'outboxMessage' | 'emailSuppression' | 'emailPreference'
>;

type ClaimedRow = {
  id: string;
  dedupeKey: string;
  template: string;
  category: string;
  essential: boolean;
  recipient: string;
  userId: string | null;
  data: unknown;
  attempts: number;
  maxAttempts: number;
};

export type EnqueueMailInput = {
  template: MailTemplateName;
  to: string;
  data?: MailTemplateData;
  userId?: string;
  /** Stable event key, e.g. `booking-accepted:<bookingId>:learner`. */
  dedupeKey?: string;
  maxAttempts?: number;
};

export type OutboxProcessResult = {
  claimed: number;
  sent: number;
  failed: number;
  dead: number;
  suppressed: number;
  skipped: number;
};

const MAX_BACKOFF_MS = 60 * 60 * 1000;
const BASE_BACKOFF_MS = 30 * 1000;
const RECLAIM_AFTER = '5 minutes';

export function safeOutboxError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b(token|secret|password|api[_-]?key)\s*[=:]\s*\S+/gi, '$1=[redacted]')
    .replace(/\b[a-f0-9]{32,}\b/gi, '[redacted]')
    .slice(0, 500);
}

@Injectable()
export class OutboxService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxService.name);
  private timer: NodeJS.Timeout | null = null;
  private processing = false;
  private kickScheduled = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    if (process.env.OUTBOX_WORKER_ENABLED === 'false') return;
    const pollMs = Math.max(Number(process.env.OUTBOX_POLL_MS || 2000), 250);
    this.timer = setInterval(() => {
      void this.drain().catch((error) =>
        this.logger.error(`Outbox poll failed: ${safeOutboxError(error)}`),
      );
    }, pollMs);
    // Never keep the Node process alive only for the outbox timer.
    this.timer.unref?.();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Persists one email. Passing `tx` writes the outbox row in the same
   * transaction as the domain change; callers kick the worker after commit.
   */
  async enqueue(input: EnqueueMailInput, tx?: OutboxDb) {    const db = tx ?? this.prisma;
    const template = input.template;
    const meta = getMailTemplateMeta(template);
    if (!meta) {
      throw new BadRequestException(`Unknown mail template: ${template}`);
    }
    const recipient = normalizeRecipient(input.to);
    if (!recipient || !recipient.includes('@')) {
      throw new BadRequestException('A valid recipient email is required');
    }
    const suppression = await db.emailSuppression.findUnique({
      where: { email: recipient },
    });
    const preferenceDisabled =
      !meta.essential && input.userId
        ? await this.preferenceDisabled(db, input.userId, meta.category)
        : false;
    const dedupeKey =
      input.dedupeKey || `${template}:${recipient}:${randomUUID()}`;

    try {
      const row = await db.outboxMessage.create({
        data: {
          dedupeKey,
          template,
          category: meta.category,
          essential: meta.essential,
          recipient,
          userId: input.userId,
          data: (input.data || {}) as Prisma.InputJsonValue,
          status: suppression
            ? 'suppressed'
            : preferenceDisabled
              ? 'skipped'
              : 'pending',
          maxAttempts: input.maxAttempts ?? 5,
          lastError: suppression
            ? `recipient suppressed (${suppression.reason})`
            : preferenceDisabled
              ? `preference disabled (${meta.category})`
              : null,
        },
      });
      if (!tx) this.kick();
      return row;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await db.outboxMessage.findUnique({
          where: { dedupeKey },
        });
        if (existing) return existing;
      }
      throw error;
    }
  }

  private async preferenceDisabled(
    db: Pick<Prisma.TransactionClient, 'emailPreference'>,
    userId: string,
    category: string,
  ): Promise<boolean> {
    const preference = await db.emailPreference.findUnique({
      where: { userId },
      select: { disabledCategories: true },
    });
    return Boolean(preference?.disabledCategories.includes(category));
  }

  /** Schedules a background pass without blocking the request. */
  kick() {
    if (process.env.NODE_ENV === 'test' || this.kickScheduled) return;
    this.kickScheduled = true;
    setTimeout(() => {
      this.kickScheduled = false;
      void this.drain().catch((error) =>
        this.logger.error(`Outbox kick failed: ${safeOutboxError(error)}`),
      );
    }, 10).unref?.();
  }

  /**
   * Claims due rows with FOR UPDATE SKIP LOCKED, then sends them outside the
   * claim transaction. Multiple API processes can safely run this worker.
   */
  async processBatch(limit = 20): Promise<OutboxProcessResult> {
    if (this.processing) {
      return {
        claimed: 0,
        sent: 0,
        failed: 0,
        dead: 0,
        suppressed: 0,
        skipped: 0,
      };
    }
    this.processing = true;
    try {
      const claimed = await this.prisma.$queryRaw<ClaimedRow[]>(Prisma.sql`
        WITH candidates AS (
          SELECT "id"
          FROM "OutboxMessage"
          WHERE (
              "status" IN ('pending', 'failed')
              AND "nextAttemptAt" <= now()
            )
            OR (
              "status" = 'sending'
              AND "updatedAt" < now() - interval '${Prisma.raw(RECLAIM_AFTER)}'
            )
          ORDER BY "nextAttemptAt" ASC
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "OutboxMessage" o
        SET "status" = 'sending',
            "attempts" = o."attempts" + 1,
            "updatedAt" = now()
        FROM candidates c
        WHERE o."id" = c."id"
        RETURNING o."id", o."dedupeKey", o."template", o."category",
                  o."essential", o."recipient", o."userId", o."data",
                  o."attempts", o."maxAttempts"
      `);

      const result: OutboxProcessResult = {
        claimed: claimed.length,
        sent: 0,
        failed: 0,
        dead: 0,
        suppressed: 0,
        skipped: 0,
      };

      for (const row of claimed) {
        const outcome = await this.deliver(row);
        result[outcome] += 1;
      }
      return result;
    } finally {
      this.processing = false;
    }
  }

  /** Drains due work; used by admin "process now" and the smoke script. */
  async drain(maxBatches = 10, limit = 20) {
    const total: OutboxProcessResult = {
      claimed: 0,
      sent: 0,
      failed: 0,
      dead: 0,
      suppressed: 0,
      skipped: 0,
    };
    for (let batch = 0; batch < maxBatches; batch += 1) {
      const result = await this.processBatch(limit);
      total.claimed += result.claimed;
      total.sent += result.sent;
      total.failed += result.failed;
      total.dead += result.dead;
      total.suppressed += result.suppressed;
      total.skipped += result.skipped;
      if (result.claimed === 0) break;
    }
    return total;
  }

  private async deliver(
    row: ClaimedRow,
  ): Promise<'sent' | 'failed' | 'dead' | 'suppressed' | 'skipped'> {
    try {
      const suppression = await this.prisma.emailSuppression.findUnique({
        where: { email: row.recipient },
      });
      if (suppression) {
        await this.markSuppressed(row.id, suppression.reason);
        return 'suppressed';
      }
      if (!isMailTemplateName(row.template)) {
        await this.markDead(row.id, 'Unknown template');
        return 'dead';
      }
      if (
        !row.essential &&
        row.userId &&
        (await this.preferenceDisabled(
          this.prisma,
          row.userId,
          row.category,
        ))
      ) {
        await this.markSkipped(row.id, row.category);
        return 'skipped';
      }
      const baseData =
        row.data && typeof row.data === 'object'
          ? (row.data as MailTemplateData)
          : {};
      const unsubscribe = this.unsubscribeFor(row);
      const data = unsubscribe
        ? { ...baseData, unsubscribeUrl: unsubscribe.humanUrl }
        : baseData;
      const headers = this.headersFor(row, unsubscribe);
      const sent = await this.mail.sendNow(
        row.template,
        row.recipient,
        data,
        headers,
      );
      await this.prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'sent',
          messageId: sent.messageId,
          transport: sent.transport,
          sentAt: new Date(),
          lastError: null,
        },
      });
      return 'sent';
    } catch (error) {
      const message = safeOutboxError(error);
      if (row.attempts >= row.maxAttempts) {
        await this.markDead(row.id, message);
        this.alertDeadLetter(row.id, row.template, row.attempts);
        return 'dead';
      }
      const delay = this.backoffMs(row.attempts);
      await this.prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'failed',
          lastError: message,
          nextAttemptAt: new Date(Date.now() + delay),
        },
      });
      this.logger.warn(
        `Email ${row.id} (${row.template}) attempt ${row.attempts} failed; retrying in ${Math.round(
          delay / 1000,
        )}s: ${message}`,
      );
      return 'failed';
    }
  }

  private unsubscribeFor(row: ClaimedRow): {
    token: string;
    humanUrl: string;
    apiUrl: string;
  } | null {
    if (row.essential || !row.userId) return null;
    const token = createUnsubscribeToken(row.userId, row.category);
    const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
    const api =
      process.env.API_PUBLIC_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:3001';
    return {
      token,
      humanUrl: `${frontend}/unsubscribe?token=${encodeURIComponent(token)}`,
      apiUrl: `${api}/api/v1/email-preferences/unsubscribe?token=${encodeURIComponent(token)}`,
    };
  }

  private headersFor(
    row: ClaimedRow,
    unsubscribe: { apiUrl: string } | null,
  ): Record<string, string> {
    const domain = process.env.MAIL_SENDER_DOMAIN || 'hamclass.local';
    // Deterministic Message-ID lets the provider collapse a duplicate delivery
    // if the worker crashes after SMTP accepted the message but before the
    // outbox row was marked sent.
    const headers: Record<string, string> = {
      'Message-ID': `<outbox-${row.id}@${domain}>`,
      'X-Hamclass-Outbox-Id': row.id,
    };
    if (unsubscribe) {
      // RFC 8058 one-click unsubscribe for optional categories only.
      headers['List-Unsubscribe'] = `<${unsubscribe.apiUrl}>`;
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    }
    return headers;
  }

  private backoffMs(attempt: number): number {
    const exponential = Math.min(
      BASE_BACKOFF_MS * 2 ** Math.max(attempt - 1, 0),
      MAX_BACKOFF_MS,
    );
    const jitter = 0.8 + Math.random() * 0.4;
    return Math.round(exponential * jitter);
  }

  private async markSuppressed(id: string, reason: string) {
    await this.prisma.outboxMessage.update({
      where: { id },
      data: {
        status: 'suppressed',
        lastError: `recipient suppressed (${reason})`,
      },
    });
  }

  private async markSkipped(id: string, category: string) {
    await this.prisma.outboxMessage.update({
      where: { id },
      data: {
        status: 'skipped',
        lastError: `preference disabled (${category})`,
      },
    });
  }

  private async markDead(id: string, message: string) {
    await this.prisma.outboxMessage.update({
      where: { id },
      data: {
        status: 'dead',
        lastError: message,
        nextAttemptAt: new Date(),
      },
    });
    this.logger.error(`Dead-letter email ${id}: ${message}`);
  }

  /**
   * Alerting is intentionally provider-agnostic: log locally, and optionally
   * POST a small sanitized payload to OPS_ALERT_WEBHOOK_URL. Analytics/errors
   * never contain the recipient, token, or rendered body.
   */
  private alertDeadLetter(id: string, template: string, attempts: number) {
    const webhook = process.env.OPS_ALERT_WEBHOOK_URL;
    if (!webhook) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    timeout.unref?.();
    void fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        alert: 'email.dead_letter',
        outboxId: id,
        template,
        attempts,
        at: new Date().toISOString(),
      }),
      signal: controller.signal,
    })
      .catch((error) =>
        this.logger.warn(`Dead-letter alert webhook failed: ${safeOutboxError(error)}`),
      )
      .finally(() => clearTimeout(timeout));
  }

  async stats() {
    const grouped = await this.prisma.outboxMessage.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.status] = row._count._all;
    const oldest = await this.prisma.outboxMessage.findFirst({
      where: { status: { in: ['pending', 'failed'] } },
      orderBy: { nextAttemptAt: 'asc' },
      select: { id: true, nextAttemptAt: true, template: true },
    });
    return {
      counts,
      pending: (counts.pending || 0) + (counts.failed || 0),
      dead: counts.dead || 0,
      suppressed: counts.suppressed || 0,
      skipped: counts.skipped || 0,
      oldestDueAt: oldest?.nextAttemptAt ?? null,
      transport: this.mail.transportKind,
    };
  }

  async list(options: { status?: string; limit?: number } = {}) {
    const take = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const rows = await this.prisma.outboxMessage.findMany({
      where: options.status ? { status: options.status } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        dedupeKey: true,
        template: true,
        category: true,
        essential: true,
        recipient: true,
        status: true,
        attempts: true,
        maxAttempts: true,
        nextAttemptAt: true,
        lastError: true,
        messageId: true,
        transport: true,
        sentAt: true,
        createdAt: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      dedupeKey: row.dedupeKey,
      template: row.template,
      category: row.category,
      essential: row.essential,
      recipient: maskEmail(row.recipient),
      status: row.status,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
      nextAttemptAt: row.nextAttemptAt,
      lastError: row.lastError,
      messageId: row.messageId,
      transport: row.transport,
      sentAt: row.sentAt,
      createdAt: row.createdAt,
    }));
  }

  async retry(id: string) {
    const row = await this.prisma.outboxMessage.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Outbox message not found');
    if (!['failed', 'dead', 'suppressed', 'skipped'].includes(row.status)) {
      throw new BadRequestException('Only failed/dead/skipped messages can be retried');
    }
    const updated = await this.prisma.outboxMessage.update({
      where: { id },
      data: {
        status: 'pending',
        attempts: 0,
        lastError: null,
        nextAttemptAt: new Date(),
      },
    });
    this.kick();
    return { id: updated.id, status: updated.status };
  }

  async suppress(input: {
    email: string;
    reason: 'bounce' | 'complaint' | 'manual';
    source?: string;
    details?: string;
  }) {
    const email = normalizeRecipient(input.email);
    if (!email.includes('@')) {
      throw new BadRequestException('A valid email is required');
    }
    if (!['bounce', 'complaint', 'manual'].includes(input.reason)) {
      throw new BadRequestException('Unsupported suppression reason');
    }
    const suppression = await this.prisma.emailSuppression.upsert({
      where: { email },
      create: {
        email,
        reason: input.reason,
        source: input.source,
        details: input.details,
      },
      update: {
        reason: input.reason,
        source: input.source,
        details: input.details,
      },
    });
    const changed = await this.prisma.outboxMessage.updateMany({
      where: {
        recipient: email,
        status: { in: ['pending', 'failed', 'sending'] },
      },
      data: {
        status: 'suppressed',
        lastError: `recipient suppressed (${input.reason})`,
      },
    });
    return { email: maskEmail(email), reason: suppression.reason, changed: changed.count };
  }

  async listSuppressions(limit = 100) {
    const take = Math.min(Math.max(limit, 1), 200);
    const rows = await this.prisma.emailSuppression.findMany({
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((row) => ({ ...row, email: maskEmail(row.email) }));
  }
}
