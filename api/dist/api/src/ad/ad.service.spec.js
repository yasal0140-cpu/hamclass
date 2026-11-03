"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const ad_service_1 = __importDefault(require("./ad.service"));
const mockPrismaService = {
    university: {
        findUnique: jest.fn(),
    },
    ad: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
    },
};
describe('AdService', () => {
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        service = new ad_service_1.default(mockPrismaService);
    });
    it('should be defined', () => {
        expect(service).toBeDefined();
    });
    describe('findById', () => {
        it('should return an ad when found', async () => {
            const ad = { id: 'ad_1', userId: 'user_1', title: 'Test Ad' };
            mockPrismaService.ad.findUnique.mockResolvedValue(ad);
            const result = await service.findById('ad_1');
            expect(result).toEqual(ad);
        });
        it('should throw NotFoundException when ad not found', async () => {
            mockPrismaService.ad.findUnique.mockResolvedValue(null);
            await expect(service.findById('nonexistent')).rejects.toThrow(common_1.NotFoundException);
        });
    });
    describe('findAll', () => {
        it('should return active ads', async () => {
            const ads = [{ id: 'ad_1', status: 'active' }];
            mockPrismaService.ad.findMany.mockResolvedValue(ads);
            const result = await service.findAll();
            expect(result).toEqual(ads);
            expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith({
                where: { status: 'active', deletedAt: null },
                include: {
                    user: { select: { id: true, name: true, university: true } },
                },
                orderBy: { createdAt: 'desc' },
            });
        });
        it('filters active ads by course title and normalized university aliases', async () => {
            await service.findAll('دانشگاه‌ تهران', 'Calculus');
            expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith({
                where: {
                    status: 'active',
                    deletedAt: null,
                    courseTitle: { contains: 'Calculus', mode: 'insensitive' },
                    universityRel: {
                        is: {
                            OR: [
                                {
                                    name: {
                                        contains: 'دانشگاه‌ تهران',
                                        mode: 'insensitive',
                                    },
                                },
                                {
                                    aliases: {
                                        some: {
                                            normalizedName: { contains: 'دانشگاه تهران' },
                                        },
                                    },
                                },
                            ],
                        },
                    },
                },
                include: {
                    user: { select: { id: true, name: true, university: true } },
                },
                orderBy: { createdAt: 'desc' },
            });
        });
    });
    describe('findByUser', () => {
        it('should return ads for a user', async () => {
            const ads = [{ id: 'ad_1', userId: 'user_1' }];
            mockPrismaService.ad.findMany.mockResolvedValue(ads);
            const result = await service.findByUser('user_1');
            expect(result).toEqual(ads);
            expect(mockPrismaService.ad.findMany).toHaveBeenCalledWith({
                where: { userId: 'user_1', deletedAt: null },
                orderBy: { createdAt: 'desc' },
            });
        });
    });
    describe('create', () => {
        it('should create an ad with active status', async () => {
            const createData = {
                userId: 'user_1',
                universityId: 'uni_1',
                courseTitle: 'Calculus II',
                pricePerHour: 500000,
                deliveryMode: 'online',
            };
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni_1',
                isActive: true,
            });
            const createdAd = { id: 'ad_1', ...createData, status: 'active' };
            mockPrismaService.ad.create.mockResolvedValue(createdAd);
            const result = await service.create(createData);
            expect(result).toEqual(createdAd);
            expect(mockPrismaService.ad.create).toHaveBeenCalledWith({
                data: {
                    userId: 'user_1',
                    universityId: 'uni_1',
                    courseTitle: 'Calculus II',
                    pricePerHour: 500000,
                    deliveryMode: 'online',
                    status: 'active',
                },
            });
        });
        it('rejects ads with a missing or inactive university', async () => {
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni_1',
                isActive: false,
            });
            await expect(service.create({
                userId: 'user_1',
                universityId: 'uni_1',
                courseTitle: 'Calculus II',
                pricePerHour: 500000,
                deliveryMode: 'online',
            })).rejects.toThrow('An approved university is required');
            expect(mockPrismaService.ad.create).not.toHaveBeenCalled();
        });
    });
    describe('update', () => {
        it('should update an ad owned by the user', async () => {
            const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
            const updatedAd = {
                id: 'ad_1',
                userId: 'user_1',
                courseTitle: 'New Title',
            };
            mockPrismaService.ad.findUnique.mockResolvedValue(ad);
            mockPrismaService.ad.update.mockResolvedValue(updatedAd);
            const result = await service.update('ad_1', { courseTitle: 'New Title' }, 'user_1');
            expect(result).toEqual(updatedAd);
        });
        it('should throw ForbiddenException when user does not own the ad', async () => {
            const ad = { id: 'ad_1', userId: 'user_1', courseTitle: 'Old Title' };
            mockPrismaService.ad.findUnique.mockResolvedValue(ad);
            await expect(service.update('ad_1', { courseTitle: 'New Title' }, 'user_2')).rejects.toThrow(common_1.ForbiddenException);
        });
    });
    describe('delete', () => {
        it('should soft-delete an ad owned by the user', async () => {
            const ad = { id: 'ad_1', userId: 'user_1' };
            mockPrismaService.ad.findUnique.mockResolvedValue(ad);
            mockPrismaService.ad.update.mockResolvedValue(ad);
            await service.delete('ad_1', 'user_1');
            expect(mockPrismaService.ad.update).toHaveBeenCalledWith({
                where: { id: 'ad_1' },
                data: { deletedAt: expect.any(Date), status: 'archived' },
            });
        });
        it('should throw ForbiddenException when user does not own the ad', async () => {
            const ad = { id: 'ad_1', userId: 'user_1' };
            mockPrismaService.ad.findUnique.mockResolvedValue(ad);
            await expect(service.delete('ad_1', 'user_2')).rejects.toThrow(common_1.ForbiddenException);
        });
    });
});
//# sourceMappingURL=ad.service.spec.js.map