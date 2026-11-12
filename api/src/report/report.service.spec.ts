import { BadRequestException, ForbiddenException } from '@nestjs/common';
import ReportService from './report.service';

describe('ReportService', () => {
  const prisma = {
    ad: { findUnique: jest.fn() },
    review: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    report: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    moderationAction: { findMany: jest.fn() },
  };
  const service = new ReportService(prisma as any);

  const adTarget = { id: 'ad-1', courseTitle: 'Physics', status: 'published' };

  beforeEach(() => jest.clearAllMocks());

  it('creates a high-severity report with a public target snapshot', async () => {
    prisma.ad.findUnique.mockResolvedValue(adTarget);
    prisma.report.findUnique.mockResolvedValue(null);
    prisma.report.create.mockImplementation(async ({ data }) => data);

    const result = await service.create('reporter-1', {
      targetType: 'ad',
      targetId: 'ad-1',
      category: 'fraud',
      explanation: 'The price changed after payment',
    });

    expect(result).toMatchObject({
      reporterId: 'reporter-1',
      targetType: 'ad',
      targetId: 'ad-1',
      category: 'fraud',
      severity: 'high',
      status: 'open',
    });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetSnapshot: { kind: 'ad', ...adTarget },
      }),
    });
  });

  it('creates normal-severity reports for spam and other categories', async () => {
    prisma.ad.findUnique.mockResolvedValue(adTarget);
    prisma.report.findUnique.mockResolvedValue(null);
    prisma.report.create.mockImplementation(async ({ data }) => data);

    const result = await service.create('reporter-1', {
      targetType: 'ad',
      targetId: 'ad-1',
      category: 'spam',
    });

    expect(result).toMatchObject({ category: 'spam', severity: 'normal' });
  });

  it('returns the existing report when the reporter repeats a target', async () => {
    const existing = { id: 'report-1', status: 'open' };
    prisma.ad.findUnique.mockResolvedValue(adTarget);
    prisma.report.findUnique.mockResolvedValue(existing);

    const result = await service.create('reporter-1', {
      targetType: 'ad',
      targetId: 'ad-1',
      category: 'spam',
    });

    expect(result).toBe(existing);
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('rejects missing targets and prohibited explanations', async () => {
    prisma.ad.findUnique.mockResolvedValue(null);
    await expect(
      service.create('reporter-1', {
        targetType: 'ad',
        targetId: 'missing',
        category: 'spam',
      }),
    ).rejects.toThrow('Reported ad not found');

    prisma.ad.findUnique.mockResolvedValue(adTarget);
    await expect(
      service.create('reporter-1', {
        targetType: 'ad',
        targetId: 'ad-1',
        category: 'spam',
        explanation: 'call me at 0912 000 0000',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('orders the moderation queue by severity then age with SLA flags', async () => {
    const oldDate = new Date(Date.now() - 100 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 1 * 60 * 60 * 1000);
    prisma.report.findMany.mockResolvedValue([
      {
        id: 'high-old',
        targetType: 'ad',
        targetId: 'ad-1',
        targetSnapshot: { kind: 'ad' },
        category: 'safety',
        severity: 'high',
        status: 'open',
        createdAt: oldDate,
        reporter: { id: 'reporter-1' },
      },
      {
        id: 'normal-new',
        targetType: 'user',
        targetId: 'user-1',
        targetSnapshot: { kind: 'user' },
        category: 'other',
        severity: 'normal',
        status: 'open',
        createdAt: recentDate,
        reporter: { id: 'reporter-2' },
      },
    ]);

    const queue = await service.getModerationQueue(['moderator']);

    expect(queue.items.map((item) => item.id)).toEqual([
      'high-old',
      'normal-new',
    ]);
    expect(queue.items[0]).toMatchObject({
      ageHours: 100,
      slaHours: 24,
      slaOverdue: true,
    });
    expect(queue.items[1]).toMatchObject({ slaOverdue: false });
  });

  it('restricts the moderation queue and resolution to authorized admins', async () => {
    await expect(service.getModerationQueue(['user'])).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.resolve('report-1', 'actor', ['user']),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.dismiss('report-1', 'actor', ['finance-admin']),
    ).rejects.toThrow(ForbiddenException);
  });

  it('resolves an open report once and hides the reporter identity', async () => {
    prisma.report.findUnique.mockResolvedValueOnce({
      id: 'report-1',
      status: 'open',
      reporterId: 'reporter-1',
    });
    prisma.report.update = jest.fn().mockResolvedValue({
      id: 'report-1',
      status: 'resolved',
      resolvedAt: new Date(),
      resolutionNote: 'handled',
      createdAt: new Date(),
      reporterId: 'reporter-1',
    });

    const result = await service.resolve(
      'report-1',
      'mod-1',
      ['moderator'],
      'handled',
    );

    expect(result).toMatchObject({ id: 'report-1', status: 'resolved' });
    expect(JSON.stringify(result)).not.toContain('reporter-1');

    prisma.report.findUnique.mockResolvedValue({
      id: 'report-1',
      status: 'resolved',
    });
    await expect(
      service.resolve('report-1', 'mod-1', ['moderator']),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns report history with moderation actions', async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: 'report-1',
      reporter: { id: 'reporter-1' },
    });
    prisma.moderationAction.findMany.mockResolvedValue([
      { id: 'action-1', action: 'resolved' },
    ]);

    const result = await service.getHistory('report-1', ['moderator']);
    expect(result.actions).toHaveLength(1);
  });
});
