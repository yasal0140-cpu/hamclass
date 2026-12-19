import { Module } from '@nestjs/common';
import AdminController from './admin.controller';
import AdminOpsController from './admin-ops.controller';
import AdminService from './admin.service';
import AdminOpsService from './admin-ops.service';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionGuard } from '../auth/permission.guard';
import ReportModule from '../report/report.module';
import OutboxModule from '../mail/outbox.module';
import PaymentModule from '../payment/payment.module';

@Module({
  controllers: [AdminController, AdminOpsController],
  providers: [AdminService, AdminOpsService, PrismaService, PermissionGuard],
  exports: [AdminService, AdminOpsService],
  imports: [ReportModule, OutboxModule, PaymentModule],
})
export default class AdminModule {}
