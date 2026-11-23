import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionGuard } from '../auth/permission.guard';
import SettingsController from './settings.controller';
import { SettingsService } from './settings.service';

@Global()
@Module({
  controllers: [SettingsController],
  providers: [PrismaService, SettingsService, PermissionGuard],
  exports: [SettingsService],
})
export default class SettingsModule {}
