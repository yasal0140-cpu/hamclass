import { Module } from '@nestjs/common';
import UniversityController from './university.controller';
import UniversityService from './university.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard } from '../auth/admin.guard';

@Module({
  controllers: [UniversityController],
  providers: [UniversityService, PrismaService, AdminGuard],
  exports: [UniversityService],
})
export default class UniversityModule {}
