import { Module } from '@nestjs/common';
import AdController from './ad.controller';
import AdService from './ad.service';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [AdController],
  providers: [AdService, PrismaService],
  exports: [AdService],
})
export default class AdModule {}
