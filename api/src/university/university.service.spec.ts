import { BadRequestException, NotFoundException } from '@nestjs/common';
import UniversityService from './university.service';
import { normalizeUniversityName } from './university-normalization';

const transactionClient = {
  university: { create: jest.fn() },
  universityAlias: { create: jest.fn() },
  universitySuggestion: { update: jest.fn() },
  auditLog: { create: jest.fn() },
};

const mockPrismaService = {
  university: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  universityAlias: { findUnique: jest.fn() },
  universitySuggestion: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
  },
  $transaction: jest.fn(),
};

let service: UniversityService;

beforeEach(() => {
  jest.clearAllMocks();
  mockPrismaService.$transaction.mockImplementation(
    async (operation: (client: typeof transactionClient) => Promise<unknown>) =>
      operation(transactionClient),
  );
  service = new UniversityService(mockPrismaService as any);
});

describe('normalizeUniversityName', () => {
  it('normalizes Arabic/Persian characters, digits, whitespace, and ZWNJ', () => {
    expect(normalizeUniversityName('  دانشگاه‌ كاشان ١٢۳ ')).toBe(
      'دانشگاه کاشان 123',
    );
  });
});

describe('UniversityService', () => {
  it('lists active matches using normalized aliases', async () => {
    const results = [{ id: 'uni-1', name: 'University of Tehran' }];
    mockPrismaService.university.findMany.mockResolvedValue(results);

    await expect(service.listUniversities('دانشگاه‌ تهران')).resolves.toBe(
      results,
    );
    expect(mockPrismaService.university.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          OR: [
            { name: { contains: 'دانشگاه‌ تهران', mode: 'insensitive' } },
            {
              aliases: {
                some: { normalizedName: { contains: 'دانشگاه تهران' } },
              },
            },
          ],
        },
        take: 50,
      }),
    );
  });

  it('returns all active universities when search is empty', async () => {
    const results = [{ id: 'uni-1', name: 'University of Tehran' }];
    mockPrismaService.university.findMany.mockResolvedValue(results);

    await expect(service.listUniversities('')).resolves.toBe(results);
    expect(mockPrismaService.university.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
        take: 50,
      }),
    );
    // Ensure no OR search filter is applied for empty queries.
    const callArgs = mockPrismaService.university.findMany.mock.calls[0][0];
    expect(callArgs.where.OR).toBeUndefined();
  });

  it('returns all active universities when search is undefined', async () => {
    const results = [{ id: 'uni-1', name: 'University of Tehran' }];
    mockPrismaService.university.findMany.mockResolvedValue(results);

    await expect(service.listUniversities(undefined)).resolves.toBe(results);
    expect(mockPrismaService.university.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
        take: 50,
      }),
    );
  });

  it('returns a university with active courses and aliases', async () => {
    const university = { id: 'uni-1', aliases: [], courses: [] };
    mockPrismaService.university.findUnique.mockResolvedValue(university);

    await expect(service.getUniversity('uni-1')).resolves.toBe(university);
  });

  it('throws when a requested university does not exist', async () => {
    mockPrismaService.university.findUnique.mockResolvedValue(null);
    await expect(service.getUniversity('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates a university suggestion for review', async () => {
    const suggestion = { id: 'suggestion-1', status: 'pending' };
    mockPrismaService.universityAlias.findUnique.mockResolvedValue(null);
    mockPrismaService.universitySuggestion.findFirst.mockResolvedValue(null);
    mockPrismaService.universitySuggestion.create.mockResolvedValue(suggestion);

    await expect(
      service.suggestUniversity(
        { name: 'Amirkabir University', city: 'Tehran' },
        'user-1',
      ),
    ).resolves.toBe(suggestion);
    expect(mockPrismaService.universitySuggestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Amirkabir University',
          normalizedName: 'amirkabir university',
          submittedById: 'user-1',
        }),
      }),
    );
  });

  it('rejects a suggestion that duplicates an existing alias', async () => {
    mockPrismaService.universityAlias.findUnique.mockResolvedValue({
      universityId: 'uni-1',
    });

    await expect(
      service.suggestUniversity({ name: 'University of Tehran' }, 'user-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('approves a pending suggestion, creates an alias, and audits the action', async () => {
    mockPrismaService.universityAlias.findUnique.mockResolvedValue(null);
    mockPrismaService.universitySuggestion.findUnique.mockResolvedValue({
      id: 'suggestion-1',
      name: 'دانشگاه نمونه',
      normalizedName: 'دانشگاه نمونه',
      city: 'Tehran',
      country: 'Iran',
      status: 'pending',
    });
    transactionClient.university.create.mockResolvedValue({
      id: 'uni-new',
      name: 'دانشگاه نمونه',
    });
    transactionClient.universityAlias.create.mockResolvedValue({});
    transactionClient.universitySuggestion.update.mockResolvedValue({
      id: 'suggestion-1',
      status: 'approved',
    });
    transactionClient.auditLog.create.mockResolvedValue({});

    await expect(
      service.approveSuggestion('suggestion-1', 'admin-1', ['super-admin']),
    ).resolves.toMatchObject({ university: { id: 'uni-new' } });
    expect(transactionClient.universityAlias.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        universityId: 'uni-new',
        normalizedName: 'دانشگاه نمونه',
      }),
    });
    expect(transactionClient.auditLog.create).toHaveBeenCalled();
  });

  it('requires a reason to reject a pending suggestion', async () => {
    mockPrismaService.universitySuggestion.findUnique.mockResolvedValue({
      id: 'suggestion-1',
      name: 'Candidate',
      status: 'pending',
    });

    await expect(
      service.rejectSuggestion('suggestion-1', 'admin-1', '  ', [
        'super-admin',
      ]),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a pending suggestion and audits the reason', async () => {
    mockPrismaService.universitySuggestion.findUnique.mockResolvedValue({
      id: 'suggestion-1',
      name: 'Candidate',
      status: 'pending',
    });
    transactionClient.universitySuggestion.update.mockResolvedValue({
      id: 'suggestion-1',
      status: 'rejected',
      reviewReason: 'Not an accredited university',
    });
    transactionClient.auditLog.create.mockResolvedValue({});

    await expect(
      service.rejectSuggestion(
        'suggestion-1',
        'admin-1',
        'Not an accredited university',
        ['super-admin'],
      ),
    ).resolves.toMatchObject({ status: 'rejected' });
    expect(transactionClient.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'reject_university_suggestion',
        details: expect.stringContaining('Not an accredited university'),
      }),
    });
  });

  it('throws when approving a suggestion that does not exist', async () => {
    mockPrismaService.universitySuggestion.findUnique.mockResolvedValue(null);

    await expect(
      service.approveSuggestion('missing', 'admin-1', ['super-admin']),
    ).rejects.toThrow(NotFoundException);
  });

  it('requires the super-admin permission in university services', async () => {
    await expect(
      service.approveSuggestion('suggestion-1', 'user-1', ['moderator']),
    ).rejects.toThrow('You do not have permission for this action');
    await expect(service.listSuggestions(['finance-admin'])).rejects.toThrow(
      'You do not have permission for this action',
    );
  });

  describe('mergeUniversities', () => {
    const transactionClient = {
      university: { update: jest.fn() },
      universityAlias: { updateMany: jest.fn() },
      user: { updateMany: jest.fn() },
      ad: { updateMany: jest.fn() },
      course: { updateMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };

    beforeEach(() => {
      mockPrismaService.$transaction.mockImplementation(
        async (operation: (client: typeof transactionClient) => Promise<unknown>) =>
          operation(transactionClient),
      );
    });

    it('rejects merging a university into itself', async () => {
      await expect(
        service.mergeUniversities('uni-1', 'uni-1', 'admin-1', ['super-admin'], 'reason'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects merge without a reason', async () => {
      await expect(
        service.mergeUniversities('uni-1', 'uni-2', 'admin-1', ['super-admin'], '  '),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when source university does not exist', async () => {
      mockPrismaService.university.findUnique.mockResolvedValue(null);
      await expect(
        service.mergeUniversities('missing', 'uni-2', 'admin-1', ['super-admin'], 'reason'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects when target university does not exist', async () => {
      mockPrismaService.university.findUnique
        .mockResolvedValueOnce({ id: 'uni-1', name: 'Source', isActive: true })
        .mockResolvedValueOnce(null);
      await expect(
        service.mergeUniversities('uni-1', 'missing', 'admin-1', ['super-admin'], 'reason'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects when target university is inactive', async () => {
      mockPrismaService.university.findUnique
        .mockResolvedValueOnce({ id: 'uni-1', name: 'Source', isActive: true })
        .mockResolvedValueOnce({ id: 'uni-2', name: 'Target', isActive: false });
      await expect(
        service.mergeUniversities('uni-1', 'uni-2', 'admin-1', ['super-admin'], 'reason'),
      ).rejects.toThrow(BadRequestException);
    });

    it('merges source into target in a transaction', async () => {
      mockPrismaService.university.findUnique
        .mockResolvedValueOnce({ id: 'uni-1', name: 'Source University' })
        .mockResolvedValueOnce({ id: 'uni-2', name: 'Target University', isActive: true });
      transactionClient.university.update.mockResolvedValue({});
      transactionClient.universityAlias.updateMany.mockResolvedValue({});
      transactionClient.user.updateMany.mockResolvedValue({});
      transactionClient.ad.updateMany.mockResolvedValue({});
      transactionClient.course.updateMany.mockResolvedValue({});
      transactionClient.auditLog.create.mockResolvedValue({});

      const result = await service.mergeUniversities(
        'uni-1',
        'uni-2',
        'admin-1',
        ['super-admin'],
        'Duplicate entry',
      );

      expect(result).toMatchObject({
        sourceId: 'uni-1',
        targetId: 'uni-2',
        reason: 'Duplicate entry',
      });
      expect(transactionClient.universityAlias.updateMany).toHaveBeenCalledWith({
        where: { universityId: 'uni-1' },
        data: { universityId: 'uni-2' },
      });
      expect(transactionClient.user.updateMany).toHaveBeenCalledWith({
        where: { universityId: 'uni-1' },
        data: { universityId: 'uni-2', university: 'Target University' },
      });
      expect(transactionClient.ad.updateMany).toHaveBeenCalledWith({
        where: { universityId: 'uni-1' },
        data: { universityId: 'uni-2' },
      });
      expect(transactionClient.course.updateMany).toHaveBeenCalledWith({
        where: { universityId: 'uni-1' },
        data: { universityId: 'uni-2' },
      });
      expect(transactionClient.university.update).toHaveBeenCalledWith({
        where: { id: 'uni-1' },
        data: {
          isActive: false,
          moderationReason: 'Merged into another university',
        },
      });
      expect(transactionClient.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'merge_university',
          userId: 'admin-1',
          targetType: 'university',
          targetId: 'uni-1',
        }),
      });
    });

    it('requires super-admin permission for merge', async () => {
      await expect(
        service.mergeUniversities(
          'uni-1',
          'uni-2',
          'user-1',
          ['moderator'],
          'reason',
        ),
      ).rejects.toThrow('You do not have permission for this action');
    });
  });
});
