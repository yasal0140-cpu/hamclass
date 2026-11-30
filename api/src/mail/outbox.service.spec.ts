import { OutboxService, maskEmail, safeOutboxError } from './outbox.service';

function createPrismaMock() {
  return {
    $queryRaw: jest.fn(),
    outboxMessage: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      groupBy: jest.fn(),
    },
    emailSuppression: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
    },
    emailPreference: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
  };
}

function claimedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'outbox-1',
    dedupeKey: 'booking-accepted:1:learner',
    template: 'booking-update',
    category: 'booking',
    essential: true,
    recipient: 'learner@example.com',
    userId: 'user-1',
    data: { courseTitle: 'ریاضی' },
    attempts: 1,
    maxAttempts: 5,
    ...overrides,
  };
}

describe('OutboxService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let mail: { sendNow: jest.Mock; transportKind: 'console' };
  let service: OutboxService;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-unsubscribe-secret';
  });

  beforeEach(() => {
    prisma = createPrismaMock();
    mail = { sendNow: jest.fn(), transportKind: 'console' };
    service = new OutboxService(prisma as any, mail as any);
    jest.spyOn(service, 'kick').mockImplementation(() => undefined);
    delete process.env.OPS_ALERT_WEBHOOK_URL;
  });

  describe('enqueue', () => {
    it('normalizes the recipient and stores template metadata', async () => {
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      prisma.outboxMessage.create.mockImplementation(async ({ data }) => ({
        id: 'outbox-1',
        ...data,
      }));

      const row = await service.enqueue({
        template: 'booking-update',
        to: '  Learner@Example.COM ',
        userId: 'user-1',
        dedupeKey: 'booking:1:learner',
        data: { courseTitle: 'ریاضی' },
      });

      expect(prisma.outboxMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          recipient: 'learner@example.com',
          template: 'booking-update',
          category: 'booking',
          essential: true,
          status: 'pending',
          dedupeKey: 'booking:1:learner',
        }),
      });
      expect(row.id).toBe('outbox-1');
      expect(service.kick).toHaveBeenCalled();
    });

    it('creates suppressed rows for addresses with a hard bounce', async () => {
      prisma.emailSuppression.findUnique.mockResolvedValue({
        email: 'learner@example.com',
        reason: 'bounce',
      });
      prisma.outboxMessage.create.mockImplementation(async ({ data }) => ({
        id: 'outbox-2',
        ...data,
      }));

      await service.enqueue({
        template: 'booking-update',
        to: 'learner@example.com',
        data: {},
      });

      expect(prisma.outboxMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'suppressed',
          lastError: 'recipient suppressed (bounce)',
        }),
      });
    });

    it('creates skipped rows when an optional category is disabled', async () => {
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      prisma.emailPreference.findUnique.mockResolvedValue({
        disabledCategories: ['review'],
      });
      prisma.outboxMessage.create.mockImplementation(async ({ data }) => ({
        id: 'outbox-3',
        ...data,
      }));

      await service.enqueue({
        template: 'review-reminder',
        to: 'learner@example.com',
        userId: 'user-1',
        data: {},
      });

      expect(prisma.outboxMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'skipped',
          lastError: 'preference disabled (review)',
        }),
      });
    });

    it('never consults preferences for essential mail', async () => {
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      prisma.outboxMessage.create.mockImplementation(async ({ data }) => ({
        id: 'outbox-4',
        ...data,
      }));

      await service.enqueue({
        template: 'password-reset',
        to: 'learner@example.com',
        userId: 'user-1',
        data: {},
      });

      expect(prisma.emailPreference.findUnique).not.toHaveBeenCalled();
    });

    it('rejects unknown templates and invalid addresses', async () => {
      await expect(
        service.enqueue({ template: 'not-a-template' as any, to: 'a@b.co' }),
      ).rejects.toThrow('Unknown mail template');
      await expect(
        service.enqueue({ template: 'booking-update', to: 'not-an-email' }),
      ).rejects.toThrow('valid recipient');
    });
  });

  describe('processBatch', () => {
    it('claims due rows and marks successful sends', async () => {
      prisma.$queryRaw.mockResolvedValue([claimedRow()]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      mail.sendNow.mockResolvedValue({
        messageId: '<1@hamclass.local>',
        transport: 'console',
      });
      prisma.outboxMessage.update.mockResolvedValue({});

      const result = await service.processBatch(10);

      expect(result).toEqual({
        claimed: 1,
        sent: 1,
        failed: 0,
        dead: 0,
        suppressed: 0,
        skipped: 0,
      });
      expect(mail.sendNow).toHaveBeenCalledWith(
        'booking-update',
        'learner@example.com',
        { courseTitle: 'ریاضی' },
        expect.objectContaining({
          'X-Hamclass-Outbox-Id': 'outbox-1',
          'Message-ID': '<outbox-outbox-1@hamclass.local>',
        }),
      );
      expect(prisma.outboxMessage.update).toHaveBeenCalledWith({
        where: { id: 'outbox-1' },
        data: expect.objectContaining({
          status: 'sent',
          lastError: null,
        }),
      });
    });

    it('rechecks suppression at send time', async () => {
      prisma.$queryRaw.mockResolvedValue([claimedRow()]);
      prisma.emailSuppression.findUnique.mockResolvedValue({
        email: 'learner@example.com',
        reason: 'complaint',
      });
      prisma.outboxMessage.update.mockResolvedValue({});

      const result = await service.processBatch();

      expect(result.suppressed).toBe(1);
      expect(mail.sendNow).not.toHaveBeenCalled();
      expect(prisma.outboxMessage.update).toHaveBeenCalledWith({
        where: { id: 'outbox-1' },
        data: {
          status: 'suppressed',
          lastError: 'recipient suppressed (complaint)',
        },
      });
    });

    it('rechecks an optional-category preference at send time', async () => {
      prisma.$queryRaw.mockResolvedValue([
        claimedRow({
          template: 'review-reminder',
          category: 'review',
          essential: false,
        }),
      ]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      prisma.emailPreference.findUnique.mockResolvedValue({
        disabledCategories: ['review'],
      });
      prisma.outboxMessage.update.mockResolvedValue({});

      const result = await service.processBatch();

      expect(result.skipped).toBe(1);
      expect(mail.sendNow).not.toHaveBeenCalled();
      expect(prisma.outboxMessage.update).toHaveBeenCalledWith({
        where: { id: 'outbox-1' },
        data: {
          status: 'skipped',
          lastError: 'preference disabled (review)',
        },
      });
    });

    it('adds signed one-click unsubscribe headers only to optional mail', async () => {
      prisma.$queryRaw.mockResolvedValue([
        claimedRow({
          template: 'review-reminder',
          category: 'review',
          essential: false,
        }),
      ]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      prisma.emailPreference.findUnique.mockResolvedValue({
        disabledCategories: [],
      });
      mail.sendNow.mockResolvedValue({
        messageId: '<2@hamclass.local>',
        transport: 'console',
      });
      prisma.outboxMessage.update.mockResolvedValue({});

      const result = await service.processBatch();

      expect(result.sent).toBe(1);
      const [, , data, headers] = mail.sendNow.mock.calls[0];
      expect(data.unsubscribeUrl).toContain('/unsubscribe?token=');
      expect(headers['List-Unsubscribe']).toMatch(
        /^<http:\/\/localhost:3001\/api\/v1\/email-preferences\/unsubscribe\?token=/,
      );
      expect(headers['List-Unsubscribe-Post']).toBe(
        'List-Unsubscribe=One-Click',
      );
    });

    it('schedules exponential backoff on a transient failure', async () => {
      prisma.$queryRaw.mockResolvedValue([claimedRow({ attempts: 2 })]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      mail.sendNow.mockRejectedValue(new Error('SMTP timeout'));
      prisma.outboxMessage.update.mockResolvedValue({});

      const now = Date.now();
      const result = await service.processBatch();

      expect(result.failed).toBe(1);
      const update = prisma.outboxMessage.update.mock.calls[0][0];
      expect(update.data.status).toBe('failed');
      expect(update.data.lastError).toBe('SMTP timeout');
      expect(update.data.nextAttemptAt.getTime()).toBeGreaterThan(now);
      expect(update.data.nextAttemptAt.getTime()).toBeLessThanOrEqual(
        now + 60 * 60 * 1000,
      );
    });

    it('dead-letters after the maximum attempts', async () => {
      prisma.$queryRaw.mockResolvedValue([
        claimedRow({ attempts: 5, maxAttempts: 5 }),
      ]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      mail.sendNow.mockRejectedValue(new Error('permanent failure'));
      prisma.outboxMessage.update.mockResolvedValue({});

      const result = await service.processBatch();

      expect(result.dead).toBe(1);
      expect(prisma.outboxMessage.update).toHaveBeenCalledWith({
        where: { id: 'outbox-1' },
        data: expect.objectContaining({
          status: 'dead',
          lastError: 'permanent failure',
        }),
      });
    });

    it('never exposes tokens or URLs in persisted errors', async () => {
      prisma.$queryRaw.mockResolvedValue([claimedRow()]);
      prisma.emailSuppression.findUnique.mockResolvedValue(null);
      mail.sendNow.mockRejectedValue(
        new Error(
          'Failed https://hamclass.example/verify?token=abc123 Bearer secret-token',
        ),
      );
      prisma.outboxMessage.update.mockResolvedValue({});

      await service.processBatch();

      const error = prisma.outboxMessage.update.mock.calls[0][0].data
        .lastError as string;
      expect(error).not.toContain('https://');
      expect(error).not.toContain('abc123');
      expect(error).not.toContain('secret-token');
    });
  });

  describe('safe admin views', () => {
    it('masks recipients in list responses', async () => {
      prisma.outboxMessage.findMany.mockResolvedValue([
        {
          id: 'outbox-1',
          recipient: 'learner@example.com',
          data: { token: 'secret' },
        },
      ]);

      const rows = await service.list();

      expect(rows[0].recipient).toBe('l***@example.com');
      expect((rows[0] as any).data).toBeUndefined();
    });

    it('masks suppressions and never returns the raw address', async () => {
      prisma.emailSuppression.findMany.mockResolvedValue([
        { email: 'bounced@example.com', reason: 'bounce' },
      ]);

      const rows = await service.listSuppressions();

      expect(rows[0].email).toBe('b***@example.com');
    });
  });
});

describe('outbox helpers', () => {
  it('masks malformed and valid addresses', () => {
    expect(maskEmail('learner@example.com')).toBe('l***@example.com');
    expect(maskEmail('broken')).toBe('***');
  });

  it('redacts URLs, long hex tokens and secret assignments', () => {
    const result = safeOutboxError(
      'see https://example.com/a?token=1 and token=abcd1234 password=hunter2 ' +
        'a'.repeat(40),
    );
    expect(result).toContain('[url]');
    expect(result).not.toContain('hunter2');
    expect(result).not.toContain('a'.repeat(40));
  });
});
