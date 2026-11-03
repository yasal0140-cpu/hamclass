import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { assertPermission } from '../auth/permissions';

@Injectable()
export default class CourseService {
  constructor(private prisma: PrismaService) {}

  async listCourses(universityId?: string) {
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

  async getCourse(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: { university: true },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    return course;
  }

  async createCourse(dto: CreateCourseDto, roles: readonly string[]) {
    assertPermission(roles, 'universities:manage');
    const university = await this.prisma.university.findUnique({
      where: { id: dto.universityId },
    });
    if (!university) {
      throw new NotFoundException('University not found');
    }
    if (!university.isActive) {
      throw new BadRequestException('University is not active');
    }

    const existing = await this.prisma.course.findFirst({
      where: {
        universityId: dto.universityId,
        title: dto.title,
      },
    });
    if (existing) {
      throw new BadRequestException(
        'Course already exists for this university',
      );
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
}
