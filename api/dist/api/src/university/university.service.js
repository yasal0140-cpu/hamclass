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
const university_normalization_1 = require("./university-normalization");
let UniversityService = class UniversityService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listUniversities(search) {
        const normalizedSearch = search
            ? (0, university_normalization_1.normalizeUniversityName)(search)
            : undefined;
        return this.prisma.university.findMany({
            where: {
                isActive: true,
                ...(normalizedSearch
                    ? {
                        OR: [
                            { name: { contains: search, mode: 'insensitive' } },
                            {
                                aliases: {
                                    some: { normalizedName: { contains: normalizedSearch } },
                                },
                            },
                        ],
                    }
                    : {}),
            },
            orderBy: { name: 'asc' },
            select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                country: true,
                aliases: { select: { name: true } },
                _count: { select: { ads: true } },
            },
            take: 50,
        });
    }
    async getUniversity(id) {
        const university = await this.prisma.university.findUnique({
            where: { id },
            include: {
                courses: { where: { isActive: true }, orderBy: { title: 'asc' } },
                aliases: { orderBy: { name: 'asc' } },
                _count: { select: { ads: true } },
            },
        });
        if (!university) {
            throw new common_1.NotFoundException('University not found');
        }
        return university;
    }
    async createUniversity(dto, adminId) {
        const normalizedName = (0, university_normalization_1.normalizeUniversityName)(dto.name);
        const existing = await this.prisma.universityAlias.findUnique({
            where: { normalizedName },
        });
        if (existing) {
            throw new common_1.BadRequestException('University name or alias already exists');
        }
        const slug = dto.slug.toLocaleLowerCase('en-US');
        return this.prisma.$transaction(async (tx) => {
            const university = await tx.university.create({
                data: {
                    name: dto.name.trim(),
                    slug,
                    city: dto.city?.trim(),
                    country: dto.country?.trim() || 'Iran',
                    isActive: dto.isActive ?? true,
                },
            });
            await tx.universityAlias.create({
                data: {
                    universityId: university.id,
                    name: dto.name.trim(),
                    normalizedName,
                },
            });
            await tx.auditLog.create({
                data: {
                    userId: adminId,
                    action: 'create_university',
                    targetType: 'university',
                    targetId: university.id,
                    details: `Created university: ${university.name}`,
                },
            });
            return university;
        });
    }
    async suggestUniversity(dto, userId) {
        const normalizedName = (0, university_normalization_1.normalizeUniversityName)(dto.name);
        const existingAlias = await this.prisma.universityAlias.findUnique({
            where: { normalizedName },
        });
        if (existingAlias) {
            throw new common_1.BadRequestException('University already exists');
        }
        const pending = await this.prisma.universitySuggestion.findFirst({
            where: { normalizedName, status: 'pending' },
        });
        if (pending) {
            throw new common_1.BadRequestException('This university is already awaiting review');
        }
        return this.prisma.universitySuggestion.create({
            data: {
                name: dto.name.trim(),
                normalizedName,
                city: dto.city?.trim(),
                country: dto.country?.trim() || 'Iran',
                reason: dto.reason?.trim(),
                submittedById: userId,
            },
            select: {
                id: true,
                name: true,
                status: true,
                createdAt: true,
            },
        });
    }
    async listSuggestions() {
        return this.prisma.universitySuggestion.findMany({
            where: { status: 'pending' },
            orderBy: { createdAt: 'asc' },
            include: {
                submittedBy: { select: { id: true, username: true } },
            },
        });
    }
    async approveSuggestion(id, adminId) {
        const suggestion = await this.prisma.universitySuggestion.findUnique({
            where: { id },
        });
        if (!suggestion) {
            throw new common_1.NotFoundException('University suggestion not found');
        }
        if (suggestion.status !== 'pending') {
            throw new common_1.BadRequestException('University suggestion is not pending');
        }
        const existingAlias = await this.prisma.universityAlias.findUnique({
            where: { normalizedName: suggestion.normalizedName },
        });
        if (existingAlias) {
            throw new common_1.BadRequestException('University name or alias already exists');
        }
        return this.prisma.$transaction(async (tx) => {
            const university = await tx.university.create({
                data: {
                    name: suggestion.name,
                    slug: (0, university_normalization_1.universitySlug)(suggestion.name, suggestion.id),
                    city: suggestion.city,
                    country: suggestion.country,
                    isActive: true,
                },
            });
            await tx.universityAlias.create({
                data: {
                    universityId: university.id,
                    name: suggestion.name,
                    normalizedName: suggestion.normalizedName,
                },
            });
            const reviewed = await tx.universitySuggestion.update({
                where: { id },
                data: {
                    status: 'approved',
                    reviewedById: adminId,
                    approvedUniversityId: university.id,
                },
            });
            await tx.auditLog.create({
                data: {
                    userId: adminId,
                    action: 'approve_university_suggestion',
                    targetType: 'university_suggestion',
                    targetId: id,
                    details: `Approved "${suggestion.name}" as university ${university.id}`,
                },
            });
            return { suggestion: reviewed, university };
        });
    }
    async rejectSuggestion(id, adminId, reason) {
        const suggestion = await this.prisma.universitySuggestion.findUnique({
            where: { id },
        });
        if (!suggestion) {
            throw new common_1.NotFoundException('University suggestion not found');
        }
        if (suggestion.status !== 'pending') {
            throw new common_1.BadRequestException('University suggestion is not pending');
        }
        if (typeof reason !== 'string' || !reason.trim()) {
            throw new common_1.BadRequestException('A rejection reason is required');
        }
        return this.prisma.$transaction(async (tx) => {
            const reviewed = await tx.universitySuggestion.update({
                where: { id },
                data: {
                    status: 'rejected',
                    reviewReason: reason.trim(),
                    reviewedById: adminId,
                },
            });
            await tx.auditLog.create({
                data: {
                    userId: adminId,
                    action: 'reject_university_suggestion',
                    targetType: 'university_suggestion',
                    targetId: id,
                    details: `Rejected "${suggestion.name}". Reason: ${reason.trim()}`,
                },
            });
            return reviewed;
        });
    }
};
UniversityService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], UniversityService);
exports.default = UniversityService;
//# sourceMappingURL=university.service.js.map