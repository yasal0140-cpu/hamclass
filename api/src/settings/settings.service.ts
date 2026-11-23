import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { assertPermission, hasPermission } from '../auth/permissions';
import {
  DEFAULT_SETTINGS,
  FINANCE_SETTING_KEYS,
  SETTING_KEYS,
} from './setting-defaults';

export type EffectiveSetting = {
  key: string;
  value: string;
  version: number;
  effectiveAt: Date;
  finance: boolean;
};

const CURRENCIES = new Set(['toman', 'rial']);

function validateValue(key: string, raw: string): string {
  const value = raw.trim();
  if (!value || value.length > 200) {
    throw new BadRequestException('Setting value is invalid');
  }
  if (key === 'commission_rate') {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
      throw new BadRequestException('Commission must be an integer from 0 to 100');
    }
  } else if (key === 'currency_display') {
    if (!CURRENCIES.has(value)) {
      throw new BadRequestException('Currency display must be toman or rial');
    }
  } else if (key === 'checkout_paused') {
    if (value !== 'true' && value !== 'false') {
      throw new BadRequestException('checkout_paused must be true or false');
    }
  } else if (key === 'reminder_offsets_minutes') {
    const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
    if (
      parts.length === 0 ||
      parts.some((part) => !/^\d+$/.test(part) || Number(part) <= 0)
    ) {
      throw new BadRequestException('Reminder offsets must be positive minutes');
    }
    return parts.join(',');
  } else {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new BadRequestException('Setting value must be a non-negative integer');
    }
    if (key === 'payment_expiry_minutes' && (parsed < 1 || parsed > 10080)) {
      throw new BadRequestException('Payment expiry must be 1-10080 minutes');
    }
    if (key === 'release_delay_hours' && parsed > 720) {
      throw new BadRequestException('Release delay must be at most 720 hours');
    }
  }
  return value;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Creates the version-1 defaults once. Safe to call repeatedly. */
  async ensureDefaults() {
    for (const setting of DEFAULT_SETTINGS) {
      await this.prisma.settingVersion.upsert({
        where: { key_version: { key: setting.key, version: 1 } },
        update: {},
        create: {
          key: setting.key,
          value: setting.value,
          version: 1,
          status: 'approved',
          effectiveAt: new Date(0),
          approvedAt: new Date(0),
        },
      });
    }
  }

  async getEffective(now = new Date()) {
    await this.ensureDefaults();
    const versions = await this.prisma.settingVersion.findMany({
      where: { status: 'approved', effectiveAt: { lte: now } },
      orderBy: [{ effectiveAt: 'desc' }, { version: 'desc' }],
    });
    const values: Record<string, EffectiveSetting> = {};
    for (const version of versions) {
      if (values[version.key]) continue;
      values[version.key] = {
        key: version.key,
        value: version.value,
        version: version.version,
        effectiveAt: version.effectiveAt,
        finance: FINANCE_SETTING_KEYS.has(version.key),
      };
    }
    for (const setting of DEFAULT_SETTINGS) {
      values[setting.key] ??= {
        key: setting.key,
        value: setting.value,
        version: 0,
        effectiveAt: new Date(0),
        finance: setting.finance,
      };
    }
    return values;
  }

  async getNumber(key: string, fallback: number, now = new Date()) {
    const settings = await this.getEffective(now);
    const parsed = Number(settings[key]?.value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  async isCheckoutPaused(now = new Date()) {
    const settings = await this.getEffective(now);
    return settings.checkout_paused?.value === 'true';
  }

  async list() {
    await this.ensureDefaults();
    return this.prisma.settingVersion.findMany({
      orderBy: [{ createdAt: 'desc' }, { version: 'desc' }],
      take: 200,
      include: {
        createdBy: { select: { id: true, username: true, name: true } },
        approvedBy: { select: { id: true, username: true, name: true } },
      },
    });
  }

  async createChange(input: {
    key: string;
    value: string;
    effectiveAt?: Date | string;
    actorId: string;
    roles: readonly string[];
  }) {
    assertPermission(input.roles, 'settings:manage');
    if (!SETTING_KEYS.has(input.key)) {
      throw new BadRequestException('Unknown setting key');
    }
    if (
      FINANCE_SETTING_KEYS.has(input.key) &&
      !hasPermission(input.roles, 'settings:approve')
    ) {
      throw new ForbiddenException('Finance settings require finance approval');
    }
    const value = validateValue(input.key, input.value);
    const effectiveAt = input.effectiveAt
      ? new Date(input.effectiveAt)
      : new Date();
    if (Number.isNaN(effectiveAt.getTime())) {
      throw new BadRequestException('Effective date is invalid');
    }
    const requiresApproval = FINANCE_SETTING_KEYS.has(input.key);
    const status = requiresApproval ? 'pending' : 'approved';

    const created = await this.prisma.$transaction(async (transaction) => {
      const latest = await transaction.settingVersion.aggregate({
        where: { key: input.key },
        _max: { version: true },
      });
      return transaction.settingVersion.create({
        data: {
          key: input.key,
          value,
          version: (latest._max.version ?? 0) + 1,
          status,
          effectiveAt,
          createdById: input.actorId,
          approvedById: requiresApproval ? null : input.actorId,
          approvedAt: requiresApproval ? null : new Date(),
        },
      });
    });

    if (status === 'approved' && effectiveAt.getTime() <= Date.now()) {
      await this.materializeCompatibilityValue(input.key, value);
    }
    await this.audit.record({
      actorId: input.actorId,
      action: 'settings.create',
      targetType: 'setting',
      targetId: created.id,
      details: JSON.stringify({
        key: created.key,
        value: created.value,
        version: created.version,
        status: created.status,
        effectiveAt: created.effectiveAt.toISOString(),
      }),
    });
    return created;
  }

  async approve(id: string, actorId: string, roles: readonly string[]) {
    assertPermission(roles, 'settings:approve');
    const pending = await this.prisma.settingVersion.findUnique({
      where: { id },
    });
    if (!pending) throw new NotFoundException('Setting version not found');
    if (pending.status !== 'pending') {
      throw new BadRequestException('Setting version is not pending');
    }
    if (pending.createdById === actorId) {
      throw new ForbiddenException(
        'A different finance-admin or super-admin must approve this change',
      );
    }
    const approved = await this.prisma.settingVersion.update({
      where: { id },
      data: { status: 'approved', approvedById: actorId, approvedAt: new Date() },
    });
    if (approved.effectiveAt.getTime() <= Date.now()) {
      await this.materializeCompatibilityValue(approved.key, approved.value);
    }
    await this.audit.record({
      actorId,
      action: 'settings.approve',
      targetType: 'setting',
      targetId: approved.id,
      details: JSON.stringify({
        key: approved.key,
        value: approved.value,
        version: approved.version,
        effectiveAt: approved.effectiveAt.toISOString(),
      }),
    });
    return approved;
  }

  async reject(
    id: string,
    actorId: string,
    roles: readonly string[],
    reason?: string,
  ) {
    assertPermission(roles, 'settings:approve');
    const pending = await this.prisma.settingVersion.findUnique({
      where: { id },
    });
    if (!pending) throw new NotFoundException('Setting version not found');
    if (pending.status !== 'pending') {
      throw new BadRequestException('Setting version is not pending');
    }
    const rejected = await this.prisma.settingVersion.update({
      where: { id },
      data: { status: 'rejected', approvedById: actorId, approvedAt: new Date() },
    });
    await this.audit.record({
      actorId,
      action: 'settings.reject',
      targetType: 'setting',
      targetId: id,
      details: JSON.stringify({
        key: rejected.key,
        version: rejected.version,
        reason: reason?.slice(0, 200),
      }),
    });
    return rejected;
  }

  /** Keeps the legacy single-row Settings table consistent for older readers. */
  private async materializeCompatibilityValue(key: string, value: string) {
    await this.prisma.settings.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }
}
