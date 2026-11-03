import { Module } from '@nestjs/common';
import AdController from './ad.controller';
import AdService from './ad.service';
import { PrismaService } from '../prisma/prisma.service';
import NotificationModule from '../notification/notification.module';

@Module({
  controllers: [AdController],
  providers: [AdService, PrismaService],
  imports: [NotificationModule],
  exports: [AdService],
})
export default class AdModule {}
