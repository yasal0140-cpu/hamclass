import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { SettingsService } from './settings.service';

type Version = {
  id: string;
  key: string;
  value: string;
  version: number;
  status: string;
  effectiveAt: Date;
  createdById: string | null;
  approvedById: string | null;
  approvedAt: Date | null;
  createdAt: Date;
};

describe('SettingsService versioning', () => {
  let versions: Version[];
  let nextId: number;
  const settings = { upsert: jest.fn() };
  const audit = { record: jest.fn() };
  const prisma: any = {
    settingVersion: {
      upsert: jest.fn(async ({ create }: any) => {
        if (!versions.some((v) => v.key === create.key && v.version === create.version)) {
          versions.push({
            id: `default-${create.key}-${create.version}`,
            ...create,
            createdAt: new Date(),
          });
        }
        return versions.find(
          (v) => v.key === create.key && v.version === create.version,
        );
      }),
      findMany: jest.fn(async ({ where }: any) =>
        versions
          .filter(
            (v) =>
              (!where?.status || v.status === where.status) &&
              (!where?.effectiveAt?.lte ||
                v.effectiveAt.getTime() <= where.effectiveAt.lte.getTime()) &&
              (!where?.status?.in || where.status.in.includes(v.status)),
          )
          .sort(
            (a, b) =>
              b.effectiveAt.getTime() - a.effectiveAt.getTime() ||
              b.version - a.version,
          ),
      ),
      aggregate: jest.fn(async ({ where }: any) => {
        const max = versions
          .filter((v) => v.key === where.key)
          .reduce((value, v) => Math.max(value, v.version), 0);
        return { _max: { version: max } };
      }),
      create: jest.fn(async ({ data }: any) => {
        const created = {
          id: `version-${nextId++}`,
          ...data,
          createdAt: new Date(),
        } as Version;
        versions.push(created);
        return created;
      }),
      findUnique: jest.fn(
        async ({ where }: any) => versions.find((v) => v.id === where.id) ?? null,
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const version = versions.find((v) => v.id === where.id)!;
        Object.assign(version, data);
        return version;
      }),
    },
    settings,
    $transaction: jest.fn(async (callback: any) => callback(prisma)),
  };
  let service: SettingsService;

  beforeEach(() => {
    jest.clearAllMocks();
    versions = [];
    nextId = 1;
    service = new SettingsService(prisma as any, audit as any);
  });

  it('auto-approves non-finance settings and materialises the effective value', async () => {
    const created = await service.createChange({
      key: 'currency_display',
      value: 'rial',
      actorId: 'admin-1',
      roles: ['super-admin'],
    });
    expect(created.status).toBe('approved');
    expect(settings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'currency_display' } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'settings.create' }),
    );
  });

  it('keeps finance changes pending and never materialises them before approval', async () => {
    const created = await service.createChange({
      key: 'commission_rate',
      value: '15',
      actorId: 'finance-1',
      roles: ['finance-admin'],
    });
    expect(created.status).toBe('pending');
    expect(settings.upsert).not.toHaveBeenCalled();
  });

  it('rejects self-approval of a finance change', async () => {
    const created = await service.createChange({
      key: 'commission_rate',
      value: '15',
      actorId: 'finance-1',
      roles: ['finance-admin'],
    });
    await expect(
      service.approve(created.id, 'finance-1', ['finance-admin']),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lets a second finance-admin approve a change and materialise it', async () => {
    const created = await service.createChange({
      key: 'release_delay_hours',
      value: '72',
      actorId: 'finance-1',
      roles: ['finance-admin'],
    });
    const approved = await service.approve(created.id, 'finance-2', [
      'finance-admin',
    ]);
    expect(approved.status).toBe('approved');
    expect(approved.approvedById).toBe('finance-2');
    expect(settings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'release_delay_hours' } }),
    );
  });

  it('respects effective dates for non-finance changes', async () => {
    const future = new Date(Date.now() + 60_000);
    const created = await service.createChange({
      key: 'currency_display',
      value: 'rial',
      effectiveAt: future,
      actorId: 'admin-1',
      roles: ['super-admin'],
    });
    expect(created.effectiveAt.getTime()).toBe(future.getTime());
    // Not effective now, so no compatibility write yet.
    expect(settings.upsert).not.toHaveBeenCalled();

    const before = await service.getEffective(new Date());
    expect(before.currency_display.value).toBe('toman');
    const after = await service.getEffective(new Date(future.getTime() + 1000));
    expect(after.currency_display.value).toBe('rial');
    expect(after.currency_display.version).toBe(created.version);
  });

  it('honours checkout pause only when the effective version says true', async () => {
    await service.createChange({
      key: 'checkout_paused',
      value: 'true',
      actorId: 'admin-1',
      roles: ['super-admin'],
    });
    await expect(service.isCheckoutPaused()).resolves.toBe(true);
  });

  it('validates currency and commission values', async () => {
    await expect(
      service.createChange({
        key: 'currency_display',
        value: 'dollar',
        actorId: 'admin-1',
        roles: ['super-admin'],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createChange({
        key: 'commission_rate',
        value: '101',
        actorId: 'finance-1',
        roles: ['finance-admin'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('requires finance approval permission for finance changes', async () => {
    await expect(
      service.createChange({
        key: 'commission_rate',
        value: '12',
        actorId: 'finance-1',
        roles: ['moderator'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
