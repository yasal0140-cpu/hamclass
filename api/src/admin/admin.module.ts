import { Module } from '@nestjs/common';
import AdminController from './admin.controller';
import AdminService from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionGuard } from '../auth/permission.guard';
import ReportModule from '../report/report.module';

@Module({
  controllers: [AdminController],
  providers: [AdminService, PrismaService, PermissionGuard],
  exports: [AdminService],
  imports: [ReportModule],
})
export default class AdminModule {}
