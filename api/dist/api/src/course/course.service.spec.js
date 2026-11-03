"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const course_service_1 = __importDefault(require("./course.service"));
const mockPrismaService = {
    course: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
    },
    university: {
        findUnique: jest.fn(),
    },
};
describe('CourseService', () => {
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        service = new course_service_1.default(mockPrismaService);
    });
    it('should be defined', () => {
        expect(service).toBeDefined();
    });
    describe('listCourses', () => {
        it('should return active courses', async () => {
            const mockCourses = [
                {
                    id: 'course_1',
                    title: 'Calculus II',
                    isActive: true,
                    universityId: 'uni_1',
                },
            ];
            mockPrismaService.course.findMany.mockResolvedValue(mockCourses);
            const result = await service.listCourses();
            expect(result).toEqual(mockCourses);
            expect(mockPrismaService.course.findMany).toHaveBeenCalledWith({
                where: { isActive: true },
                include: {
                    university: { select: { id: true, name: true, slug: true } },
                },
                orderBy: { title: 'asc' },
            });
        });
        it('should filter by universityId when provided', async () => {
            const mockCourses = [
                {
                    id: 'course_1',
                    title: 'Calculus II',
                    isActive: true,
                    universityId: 'uni_1',
                },
            ];
            mockPrismaService.course.findMany.mockResolvedValue(mockCourses);
            const result = await service.listCourses('uni_1');
            expect(result).toEqual(mockCourses);
            expect(mockPrismaService.course.findMany).toHaveBeenCalledWith({
                where: { isActive: true, universityId: 'uni_1' },
                include: {
                    university: { select: { id: true, name: true, slug: true } },
                },
                orderBy: { title: 'asc' },
            });
        });
    });
    describe('getCourse', () => {
        it('should return course with university', async () => {
            const mockCourse = {
                id: 'course_1',
                title: 'Calculus II',
                university: { id: 'uni_1', name: 'University of Tehran' },
            };
            mockPrismaService.course.findUnique.mockResolvedValue(mockCourse);
            const result = await service.getCourse('course_1');
            expect(result).toEqual(mockCourse);
        });
        it('should throw NotFoundException when course not found', async () => {
            mockPrismaService.course.findUnique.mockResolvedValue(null);
            await expect(service.getCourse('nonexistent')).rejects.toThrow(common_1.NotFoundException);
        });
    });
    describe('createCourse', () => {
        it('should create a new course', async () => {
            const dto = {
                title: 'Linear Algebra',
                code: 'MATH201',
                universityId: 'uni_1',
                isActive: true,
            };
            const mockCreated = { id: 'course_2', ...dto };
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni_1',
                isActive: true,
                name: 'University of Tehran',
            });
            mockPrismaService.course.findFirst.mockResolvedValue(null);
            mockPrismaService.course.create.mockResolvedValue(mockCreated);
            const result = await service.createCourse(dto);
            expect(result).toEqual(mockCreated);
            expect(mockPrismaService.course.create).toHaveBeenCalledWith({
                data: {
                    title: 'Linear Algebra',
                    code: 'MATH201',
                    universityId: 'uni_1',
                    isActive: true,
                },
            });
        });
        it('should throw NotFoundException when university not found', async () => {
            const dto = {
                title: 'Linear Algebra',
                universityId: 'nonexistent',
            };
            mockPrismaService.university.findUnique.mockResolvedValue(null);
            await expect(service.createCourse(dto)).rejects.toThrow(common_1.NotFoundException);
        });
        it('should throw BadRequestException when university is not active', async () => {
            const dto = {
                title: 'Linear Algebra',
                universityId: 'uni_1',
            };
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni_1',
                isActive: false,
            });
            await expect(service.createCourse(dto)).rejects.toThrow(common_1.BadRequestException);
        });
        it('should throw BadRequestException when course already exists', async () => {
            const dto = {
                title: 'Calculus II',
                universityId: 'uni_1',
            };
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni_1',
                isActive: true,
            });
            mockPrismaService.course.findFirst.mockResolvedValue({
                id: 'course_1',
                title: 'Calculus II',
            });
            await expect(service.createCourse(dto)).rejects.toThrow(common_1.BadRequestException);
        });
    });
});
//# sourceMappingURL=course.service.spec.js.map