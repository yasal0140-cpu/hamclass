import {
  Controller,
  Post,
  Patch,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import ReviewService from './review.service';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';

@Controller('reviews')
export default class ReviewController {
  constructor(private reviewService: ReviewService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async create(@Body() body: CreateReviewDto, @Request() req: any) {
    return this.reviewService.create(
      body.bookingId,
      req.user.id,
      body.tutorId,
      body.rating,
      body.comment,
    );
  }

  @Patch(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async update(
    @Param('id', ParseUUIDPipe) reviewId: string,
    @Body() body: UpdateReviewDto,
    @Request() req: any,
  ) {
    return this.reviewService.update(
      reviewId,
      req.user.id,
      body.rating,
      body.comment,
    );
  }

  @Get('eligibility/:bookingId')
  @UseGuards(AuthGuard)
  async getEligibility(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.reviewService.getEligibility(bookingId, req.user.id);
  }

  @Get('tutor/:tutorId/stats')
  async getTutorStats(@Param('tutorId', ParseUUIDPipe) tutorId: string) {
    return this.reviewService.getTutorStats(tutorId);
  }

  @Get('tutor/:tutorId')
  async getByTutor(@Param('tutorId', ParseUUIDPipe) tutorId: string) {
    return this.reviewService.findByTutor(tutorId);
  }

  @Get('booking/:bookingId')
  @UseGuards(AuthGuard)
  async getByBooking(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Request() req: any,
  ) {
    return this.reviewService.findByBooking(
      bookingId,
      req.user.id,
      req.user.roles,
    );
  }
}
