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
const university_normalization_1 = require("../university/university-normalization");
const shared_1 = require("shared");
let AdService = class AdService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findById(adId) {
        const ad = await this.prisma.ad.findUnique({
            where: { id: adId },
            include: {
                user: { select: { id: true, name: true, username: true } },
            },
        });
        if (!ad || ad.deletedAt) {
            throw new common_1.NotFoundException('Ad not found');
        }
        return ad;
    }
    async findAll(university, courseTitle) {
        const universitySearch = university?.trim();
        const normalizedUniversity = universitySearch
            ? (0, university_normalization_1.normalizeUniversityName)(universitySearch)
            : undefined;
        const courseSearch = courseTitle?.trim();
        return this.prisma.ad.findMany({
            where: {
                status: 'active',
                deletedAt: null,
                ...(courseSearch
                    ? {
                        courseTitle: {
                            contains: courseSearch,
                            mode: 'insensitive',
                        },
                    }
                    : {}),
                ...(universitySearch && normalizedUniversity
                    ? {
                        universityRel: {
                            is: {
                                OR: [
                                    {
                                        name: {
                                            contains: universitySearch,
                                            mode: 'insensitive',
                                        },
                                    },
                                    {
                                        aliases: {
                                            some: {
                                                normalizedName: {
                                                    contains: normalizedUniversity,
                                                },
                                            },
                                        },
                                    },
                                ],
                            },
                        },
                    }
                    : {}),
            },
            include: {
                user: { select: { id: true, name: true, university: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async findByUser(userId) {
        return this.prisma.ad.findMany({
            where: { userId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
        });
    }
    async create(data) {
        if ((0, shared_1.containsProhibitedPublicText)(data.courseTitle)) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        const university = await this.prisma.university.findUnique({
            where: { id: data.universityId },
            select: { id: true, isActive: true },
        });
        if (!university || !university.isActive) {
            throw new common_1.BadRequestException('An approved university is required');
        }
        return this.prisma.ad.create({
            data: {
                userId: data.userId,
                universityId: university.id,
                courseTitle: data.courseTitle,
                pricePerHour: data.pricePerHour,
                deliveryMode: data.deliveryMode,
                status: 'active',
            },
        });
    }
    async update(adId, data, userId) {
        if (data.courseTitle && (0, shared_1.containsProhibitedPublicText)(data.courseTitle)) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        const ad = await this.findById(adId);
        if (ad.userId !== userId) {
            throw new common_1.ForbiddenException('You can only update your own ads');
        }
        return this.prisma.ad.update({
            where: { id: adId },
            data,
        });
    }
    async delete(adId, userId) {
        const ad = await this.findById(adId);
        if (ad.userId !== userId) {
            throw new common_1.ForbiddenException('You can only delete your own ads');
        }
        return this.prisma.ad.update({
            where: { id: adId },
            data: { deletedAt: new Date(), status: 'archived' },
        });
    }
};
AdService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdService);
exports.default = AdService;
//# sourceMappingURL=ad.service.js.map