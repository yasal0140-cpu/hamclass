import { BadRequestException, NotFoundException } from '@nestjs/common';
import CourseService from './course.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';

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
  let service: CourseService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CourseService(mockPrismaService as any);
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
      await expect(service.getCourse('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createCourse', () => {
    it('should create a new course', async () => {
      const dto: CreateCourseDto = {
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

      const result = await service.createCourse(dto, ['super-admin']);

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

    it('requires the super-admin permission in the service', async () => {
      await expect(
        service.createCourse(
          {
            title: 'Linear Algebra',
            universityId: 'uni_1',
          },
          ['finance-admin'],
        ),
      ).rejects.toThrow('You do not have permission for this action');
      expect(mockPrismaService.university.findUnique).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when university not found', async () => {
      const dto: CreateCourseDto = {
        title: 'Linear Algebra',
        universityId: 'nonexistent',
      };
      mockPrismaService.university.findUnique.mockResolvedValue(null);

      await expect(service.createCourse(dto, ['super-admin'])).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when university is not active', async () => {
      const dto: CreateCourseDto = {
        title: 'Linear Algebra',
        universityId: 'uni_1',
      };
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni_1',
        isActive: false,
      });

      await expect(service.createCourse(dto, ['super-admin'])).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when course already exists', async () => {
      const dto: CreateCourseDto = {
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

      await expect(service.createCourse(dto, ['super-admin'])).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
