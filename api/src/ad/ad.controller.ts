import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  Patch,
  Delete,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import AdService from './ad.service';
import { CreateAdDto } from './dto/create-ad.dto';
import { UpdateAdDto } from './dto/update-ad.dto';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { RateLimit } from '../security/rate-limit.decorator';

@Controller('ads')
export default class AdController {
  constructor(private adService: AdService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async create(@Body() dto: CreateAdDto, @Request() req: any) {
    return this.adService.create({
      userId: req.user.id,
      universityId: dto.universityId,
      courseTitle: dto.courseTitle,
      pricePerHour: dto.pricePerHour,
      deliveryMode: dto.deliveryMode,
      description: dto.description,
      topics: dto.topics,
      city: dto.city,
      availabilityText: dto.availabilityText,
      level: dto.level,
    });
  }

  @Post(':id/publish')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async publish(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.publish(adId, req.user.id);
  }

  @Post(':id/pause')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async pause(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.pause(adId, req.user.id);
  }

  @Post(':id/resume')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async resume(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.resume(adId, req.user.id);
  }

  @Post(':id/hide')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async hide(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.hide(adId, req.user.id, req.user.roles);
  }

  @Post(':id/reject')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async reject(
    @Param('id', ParseUUIDPipe) adId: string,
    @Body() body: { reason: string },
    @Request() req: any,
  ) {
    return this.adService.reject(
      adId,
      req.user.id,
      req.user.roles,
      body.reason,
    );
  }

  @Post(':id/restore')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async restore(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.restore(adId, req.user.id, req.user.roles);
  }

  @Get()
  @RateLimit({ name: 'search:ads', limit: 120, windowMs: 60_000 })
  async findAll(
    @Query('university') university?: string,
    @Query('courseTitle') courseTitle?: string,
    @Query('topics') topics?: string,
    @Query('deliveryMode') deliveryMode?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minRating') minRating?: string,
    @Query('sort') sort?: 'newest' | 'cheapest' | 'highest-rated',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adService.findAll({
      university,
      courseTitle,
      topics,
      deliveryMode,
      minPrice: minPrice ? parseInt(minPrice, 10) : undefined,
      maxPrice: maxPrice ? parseInt(maxPrice, 10) : undefined,
      minRating: minRating ? parseFloat(minRating) : undefined,
      sort,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 12,
    });
  }

  @Get('my')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findMyAds(@Request() req: any) {
    return this.adService.findByUser(req.user.id);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) adId: string) {
    return this.adService.findById(adId, true);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async update(
    @Param('id', ParseUUIDPipe) adId: string,
    @Body() data: UpdateAdDto,
    @Request() req: any,
  ) {
    return this.adService.update(adId, data, req.user.id);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async remove(@Param('id', ParseUUIDPipe) adId: string, @Request() req: any) {
    return this.adService.softDelete(adId, req.user.id);
  }
}
