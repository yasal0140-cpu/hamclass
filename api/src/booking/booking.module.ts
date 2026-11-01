import { Module } from '@nestjs/common';
import BookingController from './booking.controller';
import BookingService from './booking.service';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [BookingController],
  providers: [BookingService, PrismaService],
  exports: [BookingService],
})
export default class BookingModule {}