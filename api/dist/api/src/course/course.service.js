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
let CourseService = class CourseService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listCourses(universityId) {
        return this.prisma.course.findMany({
            where: {
                isActive: true,
                ...(universityId ? { universityId } : {}),
            },
            include: {
                university: { select: { id: true, name: true, slug: true } },
            },
            orderBy: { title: 'asc' },
        });
    }
    async getCourse(id) {
        const course = await this.prisma.course.findUnique({
            where: { id },
            include: { university: true },
        });
        if (!course) {
            throw new common_1.NotFoundException('Course not found');
        }
        return course;
    }
    async createCourse(dto) {
        const university = await this.prisma.university.findUnique({
            where: { id: dto.universityId },
        });
        if (!university) {
            throw new common_1.NotFoundException('University not found');
        }
        if (!university.isActive) {
            throw new common_1.BadRequestException('University is not active');
        }
        const existing = await this.prisma.course.findFirst({
            where: {
                universityId: dto.universityId,
                title: dto.title,
            },
        });
        if (existing) {
            throw new common_1.BadRequestException('Course already exists for this university');
        }
        return this.prisma.course.create({
            data: {
                title: dto.title,
                code: dto.code,
                universityId: dto.universityId,
                isActive: dto.isActive ?? true,
            },
        });
    }
};
CourseService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CourseService);
exports.default = CourseService;
//# sourceMappingURL=course.service.js.map