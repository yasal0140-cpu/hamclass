"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const shared_1 = require("shared");
let ProfileService = class ProfileService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getProfile(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                name: true,
                username: true,
                university: true,
                universityId: true,
                universityRel: { select: { name: true } },
                major: true,
                biography: true,
                createdAt: true,
                ads: {
                    where: { status: 'active' },
                    select: {
                        id: true,
                        courseTitle: true,
                        pricePerHour: true,
                        deliveryMode: true,
                        status: true,
                        createdAt: true,
                    },
                    orderBy: { createdAt: 'desc' },
                },
                tutorReviews: {
                    select: {
                        id: true,
                        rating: true,
                        comment: true,
                        createdAt: true,
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        const reviews = user.tutorReviews;
        const averageRating = reviews.length > 0
            ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
            : 0;
        return {
            id: user.id,
            name: user.name,
            username: user.username,
            university: user.universityRel?.name ?? user.university,
            universityId: user.universityId,
            major: user.major,
            biography: user.biography,
            createdAt: user.createdAt,
            activeAds: user.ads,
            reviews: user.tutorReviews.map((r) => ({
                id: r.id,
                rating: r.rating,
                comment: r.comment,
                createdAt: r.createdAt,
            })),
            averageRating: Math.round(averageRating * 10) / 10,
            reviewCount: reviews.length,
        };
    }
    async updateProfile(userId, dto) {
        if ([dto.name, dto.major, dto.biography].some((value) => value && (0, shared_1.containsProhibitedPublicText)(value))) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        const username = dto.username?.trim().toLocaleLowerCase('en-US');
        const currentUsername = user.username.trim().toLocaleLowerCase('en-US');
        if (username && username !== currentUsername) {
            const existing = await this.prisma.user.findUnique({
                where: { username },
            });
            if (existing) {
                throw new common_1.BadRequestException('Username already taken');
            }
        }
        let universityName;
        if (dto.universityId) {
            const university = await this.prisma.university.findUnique({
                where: { id: dto.universityId },
                select: { id: true, name: true, isActive: true },
            });
            if (!university) {
                throw new common_1.BadRequestException('University not found');
            }
            if (!university.isActive) {
                throw new common_1.BadRequestException('University is not active');
            }
            universityName = university.name;
        }
        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
                ...(username ? { username } : {}),
                ...(dto.universityId !== undefined
                    ? {
                        universityId: dto.universityId,
                        university: universityName ?? null,
                    }
                    : {}),
                ...(dto.major !== undefined ? { major: dto.major.trim() } : {}),
                ...(dto.biography !== undefined
                    ? { biography: dto.biography.trim() }
                    : {}),
            },
            select: {
                id: true,
                name: true,
                username: true,
                university: true,
                universityId: true,
                major: true,
                biography: true,
                updatedAt: true,
            },
        });
        return updated;
    }
};
ProfileService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ProfileService);
exports.default = ProfileService;
//# sourceMappingURL=profile.service.js.map