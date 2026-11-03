import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import BookingService from './booking.service';
import CreateBookingDto from './dto/create-booking.dto';
import { AuthGuard } from '../auth/auth.guard';

@Controller('bookings')
export default class BookingController {
  constructor(private bookingService: BookingService) {}

  @Post()
  @UseGuards(AuthGuard)
  async create(@Body() dto: CreateBookingDto, @Request() req: any) {
    return this.bookingService.createBooking(
      req.user.id,
      dto.adId,
      dto.startTime,
      dto.endTime,
    );
  }

  @Post(':id/confirm')
  @UseGuards(AuthGuard)
  async confirm(@Param('id') bookingId: string, @Request() req: any) {
    return this.bookingService.confirmBooking(bookingId, req.user.id);
  }

  @Post(':id/complete')
  @UseGuards(AuthGuard)
  async complete(@Param('id') bookingId: string, @Request() req: any) {
    return this.bookingService.completeBooking(bookingId, req.user.id);
  }

  @Post(':id/cancel')
  @UseGuards(AuthGuard)
  async cancel(
    @Param('id') bookingId: string,
    @Body() body: { hoursBeforeStart: number },
    @Request() req: any,
  ) {
    return this.bookingService.cancelBooking(
      bookingId,
      body.hoursBeforeStart,
      req.user.id,
    );
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(@Param('id') bookingId: string) {
    return this.bookingService.getBooking(bookingId);
  }

  @Get('my/learner/:userId')
  @UseGuards(AuthGuard)
  async getLearnerBookings(@Param('userId') userId: string) {
    return this.bookingService.getUserBookings(userId, 'learner');
  }

  @Get('my/tutor/:userId')
  @UseGuards(AuthGuard)
  async getTutorBookings(@Param('userId') userId: string) {
    return this.bookingService.getUserBookings(userId, 'tutor');
  }
}
