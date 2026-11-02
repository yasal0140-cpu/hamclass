import { Module } from '@nestjs/common';
import CourseController from './course.controller';
import CourseService from './course.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard } from '../auth/admin.guard';

@Module({
  controllers: [CourseController],
  providers: [CourseService, PrismaService, AdminGuard],
  exports: [CourseService],
})
export default class CourseModule {}
