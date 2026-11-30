import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  analyticsFunnelStages,
  parseAnalyticsEvent,
  type AnalyticsEvent,
} from 'shared';
import { PrismaService } from '../prisma/prisma.service';

export type TrackOptions = {
  /** Optional deterministic key so retries/replays never double-count. */
  eventKey?: string;
  dimensions?: Record<string, unknown>;
};

export type AnalyticsFunnelStage = {
  name: AnalyticsEvent['name'];
  count: number;
  /** Count divided by the first funnel stage; may exceed 1 when the event
   * includes users from earlier periods. Null when the first stage is empty. */
  shareOfFirst: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records one privacy-reviewed event. The shared schema rejects unknown
   * names and any field outside the approved dimensions, so callers cannot
   * accidentally persist emails, tokens, queries, user ids, or money values.
   * Analytics is best-effort: a write failure never breaks the domain action.
   */
  async track(
    name: AnalyticsEvent['name'],
    options: TrackOptions = {},
  ): Promise<void> {
    const occurredAt = new Date();
    try {
      const event = parseAnalyticsEvent({
        name,
        occurredAt: occurredAt.toISOString(),
        ...(options.dimensions ?? {}),
      });
      const { name: _name, occurredAt: _occurredAt, ...dimensions } = event;
      await this.prisma.analyticsEvent.createMany({
        data: [
          {
            name: event.name,
            occurredAt,
            eventKey: options.eventKey,
            dimensions: dimensions as Prisma.InputJsonValue,
          },
        ],
        skipDuplicates: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.warn(
        `Analytics event dropped (${name}): ${message.slice(0, 160)}`,
      );
    }
  }

  async funnel(days = 30) {
    const safeDays = Number.isFinite(days)
      ? Math.min(Math.max(Math.trunc(days), 1), 365)
      : 30;
    const now = new Date();
    const start = new Date(now.getTime() - safeDays * DAY_MS);
    const grouped = await this.prisma.analyticsEvent.groupBy({
      by: ['name'],
      where: { occurredAt: { gte: start } },
      _count: { _all: true },
    });
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.name] = row._count._all;

    const firstCount = counts[analyticsFunnelStages[0]] ?? 0;
    const stages: AnalyticsFunnelStage[] = analyticsFunnelStages.map((name) => {
      const count = counts[name] ?? 0;
      return {
        name,
        count,
        shareOfFirst: firstCount > 0 ? count / firstCount : null,
      };
    });

    return {
      period: {
        days: safeDays,
        start: start.toISOString(),
        end: now.toISOString(),
        timezone: 'UTC',
      },
      stages,
      totalEvents: stages.reduce((sum, stage) => sum + stage.count, 0),
      privacy:
        'Server-side counts only; events contain no user id, IP, query text, token, payment or file data.',
    };
  }
}
