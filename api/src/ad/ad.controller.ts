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
} from '@nestjs/common';
import AdService from './ad.service';
import { CreateAdDto } from './dto/create-ad.dto';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';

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
    });
  }

  @Get()
  async findAll(
    @Query('university') university?: string,
    @Query('courseTitle') courseTitle?: string,
  ) {
    return this.adService.findAll(university, courseTitle);
  }

  @Get('my')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findMyAds(@Request() req: any) {
    return this.adService.findByUser(req.user.id);
  }

  @Get(':id')
  async findOne(@Param('id') adId: string) {
    return this.adService.findById(adId);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async update(
    @Param('id') adId: string,
    @Body() data: any,
    @Request() req: any,
  ) {
    return this.adService.update(adId, data, req.user.id);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async remove(@Param('id') adId: string, @Request() req: any) {
    return this.adService.delete(adId, req.user.id);
  }
}
