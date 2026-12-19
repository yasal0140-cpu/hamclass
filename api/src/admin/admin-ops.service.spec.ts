import { BadRequestException, ForbiddenException } from '@nestjs/common';
import AdminOpsService from './admin-ops.service';

function createPrisma() {
  const prisma: any = {
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({ id: 'user-1' }),
    },
    userNote: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(async ({ data }: any) => ({
        id: 'note-1',
        ...data,
        createdAt: new Date(),
        author: { id: data.authorId, username: 'support', name: null },
      })),
    },
    moderationAction: { findMany: jest.fn().mockResolvedValue([]) },
    role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-1', name: 'support' }) },
    userRole: {
      findMany: jest.fn().mockResolvedValue([{ role: { name: 'user' } }]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({}),
    },
    auditLog: { findMany: jest.fn().mockResolvedValue([]) },
    ad: { findMany: jest.fn().mockResolvedValue([]) },
    resource: { findMany: jest.fn().mockResolvedValue([]) },
    review: { findMany: jest.fn().mockResolvedValue([]) },
    report: { findMany: jest.fn().mockResolvedValue([]) },
    payment: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    payoutRequest: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    ledgerAccount: { findMany: jest.fn().mockResolvedValue([]) },
    ledgerTransaction: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    ledgerPosting: {
      aggregate: jest.fn().mockResolvedValue({
        _sum: { debit: 900, credit: 0 },
        _count: { _all: 1 },
      }),
    },
    financialTransaction: {
      aggregate: jest.fn().mockResolvedValue({
        _sum: { amount: 1000 },
        _count: { _all: 1 },
      }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    university: { findUnique: jest.fn().mockResolvedValue({ id: 'uni-1' }) },
    universityAlias: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }: any) => ({ id: 'alias-1', ...data })),
      delete: jest.fn().mockResolvedValue({}),
    },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return prisma;
}

describe('AdminOpsService', () => {
  let prisma: any;
  let audit: { record: jest.Mock };
  let service: AdminOpsService;

  beforeEach(() => {
    prisma = createPrisma();
    audit = { record: jest.fn().mockResolvedValue({}) };
    service = new AdminOpsService(prisma as any, audit as any);
  });

  it('records an audit event for sensitive user profile views and scopes personal data', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'learner',
      email: 'learner@example.com',
    });
    const result = await service.getUserProfile('user-1', {
      id: 'support-1',
      roles: ['support'],
    });
    expect(result.user.email).toBe('learner@example.com');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'support-1',
        action: 'admin.user.view',
        targetId: 'user-1',
      }),
    );
  });

  it('allows support to add internal notes but not to change roles', async () => {
    const note = await service.addUserNote('user-1', 'Identity checked by phone', {
      id: 'support-1',
      roles: ['support'],
    });
    expect(note.body).toBe('Identity checked by phone');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.user.note' }),
    );

    await expect(
      service.changeUserRole('user-1', 'moderator', {
        id: 'support-1',
        roles: ['support'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects self role changes and invalid assignable roles', async () => {
    await expect(
      service.changeUserRole('admin-1', 'finance-admin', {
        id: 'admin-1',
        roles: ['super-admin'],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.changeUserRole('user-1', 'user', {
        id: 'admin-1',
        roles: ['super-admin'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('replaces elevated roles and audits a role change', async () => {
    const result = await service.changeUserRole('user-1', 'support', {
      id: 'admin-1',
      roles: ['super-admin'],
    });
    expect(result).toEqual({ userId: 'user-1', role: 'support' });
    expect(prisma.userRole.deleteMany).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.role.change', targetId: 'user-1' }),
    );
  });

  it('does not allow audit browsing without audit:read', async () => {
    await expect(
      service.listAudit(
        { id: 'mod-1', roles: ['moderator'] },
        { limit: 10 },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('restricts finance exports, caps rows, and audits the export', async () => {
    await expect(
      service.export('payments', { id: 'mod-1', roles: ['moderator'] }),
    ).rejects.toThrow(ForbiddenException);

    prisma.payment.findMany.mockResolvedValue([
      {
        id: 'payment-1',
        type: 'class',
        amount: 1000,
        status: 'held',
        createdAt: new Date('2026-11-19T00:00:00Z'),
      },
    ]);
    const result = await service.export('payments', {
      id: 'finance-1',
      roles: ['finance-admin'],
    });
    expect(result.rowCount).toBe(1);
    expect(result.cap).toBe(1000);
    expect(result.csv).toContain('payment-1');
    expect(result.csv).not.toContain('@'); // no emails in finance exports
    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 1000 }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.export.payments' }),
    );
  });

  it('reports a reconciliation variance without exposing provider secrets', async () => {
    const result = await service.getReconciliation(
      { id: 'finance-1', roles: ['finance-admin'] },
      '2026-11-19',
    );
    expect(result.provider.total).toBe(1000);
    expect(result.ledger.total).toBe(900);
    expect(result.variance).toBe(100);
    expect(result.status).toBe('variance');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.finance.reconciliation.view' }),
    );
  });

  it('manages university aliases with audit records', async () => {
    const alias = await service.addAlias('uni-1', 'دانشگاه تهران', {
      id: 'admin-1',
      roles: ['super-admin'],
    });
    expect(alias.name).toBe('دانشگاه تهران');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'university.alias.add' }),
    );
  });

  describe('manual card finance review', () => {
    it('lists manual_card payments for finance roles and audits the read', async () => {
      prisma.payment.findMany.mockResolvedValue([
        {
          id: 'payment-406',
          provider: 'manual_card',
          trackingCode: 'seed-tracking-406',
          status: 'pending',
        },
      ]);
      const result = await service.getManualCardPayments({
        id: 'finance-1',
        roles: ['finance-admin'],
      });
      expect(result).toHaveLength(1);
      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { provider: 'manual_card' },
          select: expect.objectContaining({
            trackingCode: true,
            status: true,
          }),
        }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'finance-1',
          action: 'admin.finance.manual_card.view',
        }),
      );

      await expect(
        service.getManualCardPayments({ id: 'mod-1', roles: ['moderator'] }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.confirmManualCardPayment('payment-406', {
          id: 'mod-1',
          roles: ['moderator'],
        }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.rejectManualCardPayment('payment-406', 'reason', {
          id: 'support-1',
          roles: ['support'],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('delegates confirm/reject to PaymentService with roles and audits both', async () => {
      const payments = {
        confirmManualCardPayment: jest
          .fn()
          .mockResolvedValue({ id: 'payment-1', status: 'held' }),
        rejectManualCardPayment: jest
          .fn()
          .mockResolvedValue({ id: 'payment-2', status: 'cancelled' }),
      };
      const withPayments = new AdminOpsService(
        prisma as any,
        audit as any,
        undefined,
        undefined,
        undefined,
        undefined,
        payments as any,
      );

      const confirmed = await withPayments.confirmManualCardPayment(
        'payment-1',
        { id: 'finance-1', roles: ['finance-admin'] },
      );
      expect(confirmed).toEqual({ id: 'payment-1', status: 'held' });
      expect(payments.confirmManualCardPayment).toHaveBeenCalledWith(
        'payment-1',
        'finance-1',
        ['finance-admin'],
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'finance-1',
          action: 'admin.finance.manual_card.confirm',
          targetType: 'payment',
          targetId: 'payment-1',
        }),
      );

      const rejected = await withPayments.rejectManualCardPayment(
        'payment-2',
        '  no transfer found  ',
        { id: 'finance-1', roles: ['super-admin'] },
      );
      expect(rejected).toEqual({ id: 'payment-2', status: 'cancelled' });
      expect(payments.rejectManualCardPayment).toHaveBeenCalledWith(
        'payment-2',
        'finance-1',
        ['super-admin'],
        '  no transfer found  ',
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'finance-1',
          action: 'admin.finance.manual_card.reject',
          targetType: 'payment',
          targetId: 'payment-2',
          details: JSON.stringify({ reason: 'no transfer found', status: 'cancelled' }),
        }),
      );
    });

    it('fails clearly when the payment service is unavailable', async () => {
      await expect(
        service.confirmManualCardPayment('payment-1', {
          id: 'finance-1',
          roles: ['finance-admin'],
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.rejectManualCardPayment('payment-1', undefined, {
          id: 'finance-1',
          roles: ['finance-admin'],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
