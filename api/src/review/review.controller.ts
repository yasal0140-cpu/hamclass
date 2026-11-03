import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import ReviewService from './review.service';
import { AuthGuard } from '../auth/auth.guard';
import { CreateReviewDto } from './dto/create-review.dto';

@Controller('reviews')
export default class ReviewController {
  constructor(private reviewService: ReviewService) {}

  @Post()
  @UseGuards(AuthGuard)
  async create(@Body() body: CreateReviewDto, @Request() req: any) {
    return this.reviewService.create(
      body.bookingId,
      req.user.id,
      body.tutorId,
      body.rating,
      body.comment,
    );
  }

  @Get('my/:tutorId')
  @UseGuards(AuthGuard)
  async getByTutor(@Param('tutorId') tutorId: string) {
    return this.reviewService.findByTutor(tutorId);
  }

  @Get('booking/:bookingId')
  @UseGuards(AuthGuard)
  async getByBooking(
    @Param('bookingId') bookingId: string,
    @Request() req: any,
  ) {
    return this.reviewService.findByBooking(
      bookingId,
      req.user.id,
      req.user.roles,
    );
  }
}
