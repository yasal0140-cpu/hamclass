import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { sanitizeOperationalText } from './sanitize';

export const operationalEventNames = [
  'payment_provider_error',
  'payment_release_failed',
  'payment_refund_failed',
  'resource_download_failed',
  'support_ticket_opened',
  'support_ticket_resolved',
  'support_ticket_dismissed',
] as const;

export type OperationalEventName = (typeof operationalEventNames)[number];

export const operationalOutcomes = [
  'failure',
  'retryable',
  'permanent',
  'opened',
  'resolved',
  'dismissed',
  'invalid_token',
  'expired',
  'unauthorized',
  'order_not_paid',
  'revoked',
  'file_missing',
  'checksum_mismatch',
] as const;

export type OperationalOutcome = (typeof operationalOutcomes)[number];

export type OperationalSeverity = 'info' | 'warning' | 'error';

export type RecordOperationalEvent = {
  name: OperationalEventName;
  outcome: OperationalOutcome;
  severity?: OperationalSeverity;
  value?: number;
  /** Error message or machine reason only; sanitized before storage. */
  details?: unknown;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_WINDOW_DAYS = 90;

function ageHours(from: Date | null | undefined, now: Date): number | null {
  if (!from) return null;
  return Math.max(0, Math.round((now.getTime() - from.getTime()) / 3_600_000));
}

@Injectable()
export class OpsEventsService {
  private readonly logger = new Logger(OpsEventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records one operational outcome separately from product funnel events.
   * Best-effort: an observability write must never break the domain action.
   */
  async record(event: RecordOperationalEvent): Promise<void> {
    const severity = event.severity ?? 'warning';
    const details = event.details
      ? sanitizeOperationalText(event.details)
      : null;
    try {
      await this.prisma.operationalEvent.create({
        data: {
          name: event.name,
          outcome: event.outcome,
          severity,
          value:
            Number.isSafeInteger(event.value) && Number(event.value) >= 0
              ? Number(event.value)
              : null,
          details: details || null,
          occurredAt: new Date(),
        },
      });
    } catch (error) {
      const message = sanitizeOperationalText(error, 160);
      this.logger.warn(
        `Operational event dropped (${event.name}/${event.outcome}): ${message}`,
      );
    }
  }

  /** Counts by name/outcome plus live moderation and support queue ages. */
  async summary(days = 7) {
    const safeDays = Number.isFinite(days)
      ? Math.min(Math.max(Math.trunc(days), 1), MAX_WINDOW_DAYS)
      : 7;
    const now = new Date();
    const start = new Date(now.getTime() - safeDays * DAY_MS);

    const [grouped, recent, adQueue, resourceQueue, reviewQueue, reportQueue] =
      await Promise.all([
        this.prisma.operationalEvent.groupBy({
          by: ['name', 'outcome'],
          where: { occurredAt: { gte: start } },
          _count: { _all: true },
          _max: { occurredAt: true },
        }),
        this.prisma.operationalEvent.findMany({
          where: { occurredAt: { gte: start } },
          orderBy: { occurredAt: 'desc' },
          take: 50,
          select: {
            name: true,
            outcome: true,
            severity: true,
            value: true,
            details: true,
            occurredAt: true,
          },
        }),
        this.prisma.ad.aggregate({
          where: { status: { in: ['draft', 'hidden', 'rejected'] } },
          _count: { _all: true },
          _min: { updatedAt: true },
        }),
        this.prisma.resource.aggregate({
          where: { status: { in: ['draft', 'hidden', 'rejected'] } },
          _count: { _all: true },
          _min: { updatedAt: true },
        }),
        this.prisma.review.aggregate({
          where: { OR: [{ status: 'hidden' }, { deletedAt: { not: null } }] },
          _count: { _all: true },
          _min: { createdAt: true },
        }),
        this.prisma.report.aggregate({
          where: { status: 'open' },
          _count: { _all: true },
          _min: { createdAt: true },
        }),
      ]);

    const byName = new Map<
      string,
      {
        name: string;
        total: number;
        lastOccurredAt: Date | null;
        outcomes: Record<string, number>;
      }
    >();
    for (const row of grouped) {
      const entry = byName.get(row.name) ?? {
        name: row.name,
        total: 0,
        lastOccurredAt: null,
        outcomes: {},
      };
      entry.total += row._count._all;
      entry.outcomes[row.outcome] = row._count._all;
      if (
        row._max.occurredAt &&
        (!entry.lastOccurredAt || row._max.occurredAt > entry.lastOccurredAt)
      ) {
        entry.lastOccurredAt = row._max.occurredAt;
      }
      byName.set(row.name, entry);
    }

    return {
      period: {
        days: safeDays,
        start: start.toISOString(),
        end: now.toISOString(),
        timezone: 'UTC',
      },
      totals: [...byName.values()].sort((a, b) => b.total - a.total),
      recent: recent.map((row) => ({
        name: row.name,
        outcome: row.outcome,
        severity: row.severity,
        value: row.value,
        details: row.details ? sanitizeOperationalText(row.details) : null,
        occurredAt: row.occurredAt.toISOString(),
      })),
      queues: {
        ads: {
          count: adQueue._count._all,
          oldestAgeHours: ageHours(adQueue._min.updatedAt, now),
        },
        resources: {
          count: resourceQueue._count._all,
          oldestAgeHours: ageHours(resourceQueue._min.updatedAt, now),
        },
        reviews: {
          count: reviewQueue._count._all,
          oldestAgeHours: ageHours(reviewQueue._min.createdAt, now),
        },
        supportReports: {
          count: reportQueue._count._all,
          oldestAgeHours: ageHours(reportQueue._min.createdAt, now),
        },
      },
      privacy:
        'Outcome counts and sanitized reasons only; no user ids, emails, tokens, URLs, private notes, payment data or file data.',
    };
  }
}
