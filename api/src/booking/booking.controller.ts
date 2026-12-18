import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  Query,
  BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import BookingService from './booking.service';
import CreateBookingDto from './dto/create-booking.dto';
import {
  CounterProposeDto,
  SetSessionLinkDto,
  PricePreviewDto,
} from './dto/counter-propose.dto';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { AdminGuard } from '../auth/admin.guard';

@Controller('bookings')
export default class BookingController {
  constructor(private bookingService: BookingService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async create(@Body() dto: CreateBookingDto, @Request() req: any) {
    return this.bookingService.createBooking(
      req.user.id,
      dto.adId,
      dto.startTime,
      dto.endTime,
    );
  }

  @Post('price-preview')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async pricePreview(@Body() dto: PricePreviewDto, @Request() req: any) {
    return this.bookingService.getPricePreview(
      dto.adId,
      dto.startTime,
      dto.endTime,
    );
  }

  @Post(':id/confirm')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async confirm(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.confirmBooking(bookingId, req.user.id);
  }

  @Post(':id/decline')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async decline(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.declineBooking(bookingId, req.user.id);
  }

  @Post(':id/counter-propose')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async counterPropose(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() dto: CounterProposeDto,
    @Request() req: any,
  ) {
    return this.bookingService.counterPropose(
      bookingId,
      req.user.id,
      dto.counterStartTime,
      dto.counterEndTime,
      dto.counterPrice,
    );
  }

  @Post(':id/accept-counter')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async acceptCounterPropose(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.acceptCounterPropose(bookingId, req.user.id);
  }

  @Post(':id/decline-counter')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async declineCounterPropose(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.declineCounterPropose(bookingId, req.user.id);
  }

  @Post(':id/session-link')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async setSessionLink(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() dto: SetSessionLinkDto,
    @Request() req: any,
  ) {
    return this.bookingService.setSessionLink(
      bookingId,
      req.user.id,
      dto.sessionLink,
    );
  }

  @Post(':id/confirm-completion')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async confirmCompletion(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.confirmCompletion(bookingId, req.user.id);
  }

  @Post(':id/complete')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async complete(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.completeBooking(bookingId, req.user.id);
  }

  @Post(':id/cancel')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async cancel(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.cancelBooking(bookingId, req.user.id);
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.bookingService.getBooking(
      bookingId,
      req.user.id,
      req.user.roles,
    );
  }

  @Get('my/learner/:userId')
  @UseGuards(AuthGuard)
  async getLearnerBookings(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Request() req: any,
  ) {
    return this.bookingService.getUserBookings(
      userId,
      'learner',
      req.user.id,
      req.user.roles,
    );
  }

  @Get('my/tutor/:userId')
  @UseGuards(AuthGuard)
  async getTutorBookings(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Request() req: any,
  ) {
    return this.bookingService.getUserBookings(
      userId,
      'tutor',
      req.user.id,
      req.user.roles,
    );
  }

  @Get('inbox/tutor/:tutorId')
  @UseGuards(AuthGuard)
  async getTutorInbox(
    @Param('tutorId', ParseUUIDPipe) tutorId: string,
    @Request() req: any,
  ) {
    return this.bookingService.getTutorInbox(
      tutorId,
      req.user.id,
      req.user.roles,
    );
  }

  @Get('sent/learner/:learnerId')
  @UseGuards(AuthGuard)
  async getLearnerSentRequests(
    @Param('learnerId', ParseUUIDPipe) learnerId: string,
    @Request() req: any,
  ) {
    return this.bookingService.getLearnerSentRequests(
      learnerId,
      req.user.id,
      req.user.roles,
    );
  }

  @Post('expire-old')
  @UseGuards(AuthGuard, AdminGuard)
  async expireOldBookings(@Query('hours') hours?: string) {
    const parsed = hours === undefined ? 48 : Number(hours);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 24 * 90) {
      throw new BadRequestException(
        'hours must be an integer between 1 and 2160',
      );
    }
    return this.bookingService.expireOldBookings(parsed);
  }
}
