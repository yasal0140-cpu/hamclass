import { Controller, Post, Body, Get, Param, UseGuards } from '@nestjs/common';
import ReviewService from './review.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('reviews')
export default class ReviewController {
  constructor(private reviewService: ReviewService) {}

  @Post()
  @UseGuards(AuthGuard)
  async create(
    @Body()
    body: {
      bookingId: string;
      tutorId: string;
      rating: number;
      comment?: string;
    },
  ) {
    return this.reviewService.create(
      body.bookingId,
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
  async getByBooking(@Param('bookingId') bookingId: string) {
    return this.reviewService.findByBooking(bookingId);
  }
}
