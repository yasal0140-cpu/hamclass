import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import CourseService from './course.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';

@Controller('api/courses')
export default class CourseController {
  constructor(private courseService: CourseService) {}

  @Get()
  async listCourses(@Query('universityId') universityId?: string) {
    return this.courseService.listCourses(universityId);
  }

  @Get(':id')
  async getCourse(@Param('id') id: string) {
    return this.courseService.getCourse(id);
  }

  @Post()
  @UseGuards(AuthGuard, AdminGuard)
  async createCourse(@Body() dto: CreateCourseDto) {
    return this.courseService.createCourse(dto);
  }
}