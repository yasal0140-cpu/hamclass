import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type AuditInput = {
  actorId: string;
  action: string;
  targetType?: string;
  targetId?: string;
  /** Small, non-secret context only. Never include passwords, tokens, or file contents. */
  details?: string;
};

/**
 * Append-only administrative audit trail.
 *
 * The database trigger in the Phase 13 migration rejects UPDATE/DELETE on
 * AuditLog, so callers can only append. Callers must pass a real actor id
 * (the AuditLog foreign key enforces it).
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditInput) {
    return this.prisma.auditLog.create({
      data: {
        userId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        details: input.details,
      },
    });
  }

  async list(options: { limit?: number; action?: string } = {}) {
    const take = Math.min(Math.max(options.limit ?? 100, 1), 200);
    return this.prisma.auditLog.findMany({
      where: options.action ? { action: options.action } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        user: { select: { id: true, username: true, name: true } },
      },
    });
  }
}
