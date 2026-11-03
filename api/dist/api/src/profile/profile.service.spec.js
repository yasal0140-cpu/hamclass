"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const profile_service_1 = __importDefault(require("./profile.service"));
const mockPrismaService = {
    user: {
        findUnique: jest.fn(),
        update: jest.fn(),
    },
    university: {
        findUnique: jest.fn(),
    },
};
let service;
beforeEach(() => {
    jest.clearAllMocks();
    service = new profile_service_1.default(mockPrismaService);
});
describe('ProfileService', () => {
    it('should be defined', () => {
        expect(service).toBeDefined();
    });
    describe('getProfile', () => {
        it('should return profile with ads and reviews', async () => {
            const userId = 'user_1';
            const mockUser = {
                id: userId,
                name: 'Ali Rezaei',
                username: 'ali_rezaei',
                university: 'University of Tehran',
                universityId: 'uni_1',
                universityRel: { name: 'University of Tehran' },
                major: 'Mathematics',
                biography: 'Math tutor',
                photo: 'https://example.com/photo.jpg',
                role: 'tutor',
                emailVerified: true,
                createdAt: new Date(),
                ads: [
                    {
                        id: 'ad_1',
                        courseTitle: 'Calculus II',
                        pricePerHour: 500000,
                        deliveryMode: 'online',
                        status: 'active',
                        createdAt: new Date(),
                    },
                ],
                tutorReviews: [
                    {
                        id: 'rev_1',
                        rating: 5,
                        comment: 'Great tutor!',
                        createdAt: new Date(),
                        booking: { learner: { id: 'learner_1', name: 'Sara' } },
                    },
                ],
            };
            mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
            const result = await service.getProfile(userId);
            expect(result).toBeDefined();
            expect(result.id).toBe(userId);
            expect(result.averageRating).toBe(5);
            expect(result.reviewCount).toBe(1);
            expect(result.activeAds).toHaveLength(1);
            expect(result.university).toBe('University of Tehran');
            expect(result).not.toHaveProperty('email');
            expect(result).not.toHaveProperty('emailVerified');
            expect(result).not.toHaveProperty('role');
            expect(result).not.toHaveProperty('photo');
            expect(result.reviews[0]).not.toHaveProperty('learnerUsername');
        });
        it('should throw NotFoundException when user not found', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue(null);
            await expect(service.getProfile('nonexistent')).rejects.toThrow(common_1.NotFoundException);
        });
        it('should return 0 average rating when no reviews', async () => {
            const mockUser = {
                id: 'user_1',
                name: 'Test',
                username: 'testuser',
                university: null,
                universityId: null,
                universityRel: null,
                major: null,
                biography: null,
                photo: null,
                role: 'user',
                emailVerified: true,
                createdAt: new Date(),
                ads: [],
                tutorReviews: [],
            };
            mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
            const result = await service.getProfile('user_1');
            expect(result.averageRating).toBe(0);
            expect(result.reviewCount).toBe(0);
        });
    });
});
describe('updateProfile', () => {
    it('should update profile fields', async () => {
        const userId = 'user_1';
        const dto = {
            name: 'Updated Name',
            major: 'Physics',
            biography: 'Updated bio',
        };
        const mockUser = {
            id: userId,
            name: 'Old Name',
            username: 'testuser',
        };
        const mockUpdated = {
            id: userId,
            name: 'Updated Name',
            username: 'testuser',
            universityId: null,
            major: 'Physics',
            biography: 'Updated bio',
            photo: null,
            updatedAt: new Date(),
        };
        mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
        mockPrismaService.user.update.mockResolvedValue(mockUpdated);
        const result = await service.updateProfile(userId, dto);
        expect(result.name).toBe('Updated Name');
        expect(result.major).toBe('Physics');
        expect(mockPrismaService.user.update).toHaveBeenCalledWith({
            where: { id: userId },
            data: {
                name: 'Updated Name',
                username: undefined,
                universityId: undefined,
                major: 'Physics',
                biography: 'Updated bio',
                photo: undefined,
            },
            select: expect.any(Object),
        });
    });
    it('should throw NotFoundException when user not found', async () => {
        mockPrismaService.user.findUnique.mockResolvedValue(null);
        await expect(service.updateProfile('nonexistent', { name: 'Test' })).rejects.toThrow(common_1.NotFoundException);
    });
    it('should throw BadRequestException when username already taken', async () => {
        const userId = 'user_1';
        const dto = { username: 'taken_user' };
        const mockUser = {
            id: userId,
            name: 'Test',
            username: 'testuser',
        };
        mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
        mockPrismaService.user.findUnique
            .mockResolvedValueOnce(mockUser)
            .mockResolvedValueOnce({ id: 'other', username: 'taken_user' });
        await expect(service.updateProfile(userId, dto)).rejects.toThrow(common_1.BadRequestException);
    });
    it('should throw BadRequestException when universityId is invalid', async () => {
        const userId = 'user_1';
        const dto = { universityId: 'invalid_uni' };
        const mockUser = {
            id: userId,
            name: 'Test',
            username: 'testuser',
        };
        mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
        mockPrismaService.university.findUnique.mockResolvedValue(null);
        await expect(service.updateProfile(userId, dto)).rejects.toThrow(common_1.BadRequestException);
    });
    it('should throw BadRequestException when university is not active', async () => {
        const userId = 'user_1';
        const dto = { universityId: 'inactive_uni' };
        const mockUser = {
            id: userId,
            name: 'Test',
            username: 'testuser',
        };
        mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
        mockPrismaService.university.findUnique.mockResolvedValue({
            id: 'inactive_uni',
            isActive: false,
        });
        await expect(service.updateProfile(userId, dto)).rejects.toThrow(common_1.BadRequestException);
    });
});
//# sourceMappingURL=profile.service.spec.js.map