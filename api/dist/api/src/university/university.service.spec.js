"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const university_service_1 = __importDefault(require("./university.service"));
const university_normalization_1 = require("./university-normalization");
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
let service;
beforeEach(() => {
    jest.clearAllMocks();
    mockPrismaService.$transaction.mockImplementation(async (operation) => operation(transactionClient));
    service = new university_service_1.default(mockPrismaService);
});
describe('normalizeUniversityName', () => {
    it('normalizes Arabic/Persian characters, digits, whitespace, and ZWNJ', () => {
        expect((0, university_normalization_1.normalizeUniversityName)('  دانشگاه‌ كاشان ١٢۳ ')).toBe('دانشگاه کاشان 123');
    });
});
describe('UniversityService', () => {
    it('lists active matches using normalized aliases', async () => {
        const results = [{ id: 'uni-1', name: 'University of Tehran' }];
        mockPrismaService.university.findMany.mockResolvedValue(results);
        await expect(service.listUniversities('دانشگاه‌ تهران')).resolves.toBe(results);
        expect(mockPrismaService.university.findMany).toHaveBeenCalledWith(expect.objectContaining({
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
        }));
    });
    it('returns a university with active courses and aliases', async () => {
        const university = { id: 'uni-1', aliases: [], courses: [] };
        mockPrismaService.university.findUnique.mockResolvedValue(university);
        await expect(service.getUniversity('uni-1')).resolves.toBe(university);
    });
    it('throws when a requested university does not exist', async () => {
        mockPrismaService.university.findUnique.mockResolvedValue(null);
        await expect(service.getUniversity('missing')).rejects.toThrow(common_1.NotFoundException);
    });
    it('creates a university suggestion for review', async () => {
        const suggestion = { id: 'suggestion-1', status: 'pending' };
        mockPrismaService.universityAlias.findUnique.mockResolvedValue(null);
        mockPrismaService.universitySuggestion.findFirst.mockResolvedValue(null);
        mockPrismaService.universitySuggestion.create.mockResolvedValue(suggestion);
        await expect(service.suggestUniversity({ name: 'Amirkabir University', city: 'Tehran' }, 'user-1')).resolves.toBe(suggestion);
        expect(mockPrismaService.universitySuggestion.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                name: 'Amirkabir University',
                normalizedName: 'amirkabir university',
                submittedById: 'user-1',
            }),
        }));
    });
    it('rejects a suggestion that duplicates an existing alias', async () => {
        mockPrismaService.universityAlias.findUnique.mockResolvedValue({
            universityId: 'uni-1',
        });
        await expect(service.suggestUniversity({ name: 'University of Tehran' }, 'user-1')).rejects.toThrow(common_1.BadRequestException);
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
        await expect(service.approveSuggestion('suggestion-1', 'admin-1')).resolves.toMatchObject({ university: { id: 'uni-new' } });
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
        await expect(service.rejectSuggestion('suggestion-1', 'admin-1', '  ')).rejects.toThrow(common_1.BadRequestException);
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
        await expect(service.rejectSuggestion('suggestion-1', 'admin-1', 'Not an accredited university')).resolves.toMatchObject({ status: 'rejected' });
        expect(transactionClient.auditLog.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                action: 'reject_university_suggestion',
                details: expect.stringContaining('Not an accredited university'),
            }),
        });
    });
    it('throws when approving a suggestion that does not exist', async () => {
        mockPrismaService.universitySuggestion.findUnique.mockResolvedValue(null);
        await expect(service.approveSuggestion('missing', 'admin-1')).rejects.toThrow(common_1.NotFoundException);
    });
});
//# sourceMappingURL=university.service.spec.js.map