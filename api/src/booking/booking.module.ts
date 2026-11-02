import { Module } from '@nestjs/common';
import BookingController from './booking.controller';
import BookingService from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import AdModule from '../ad/ad.module';

@Module({
  controllers: [BookingController],
  providers: [BookingService, PrismaService],
  exports: [BookingService],
  imports: [AdModule],
})
export default class BookingModule {}
