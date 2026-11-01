import {
  Controller,
  Get,
  Put,
  Body,
  UseGuards,
  Request,
  Param,
} from '@nestjs/common';
import ProfileService from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AuthGuard } from '../auth/auth.guard';

@Controller('api/profile')
export default class ProfileController {
  constructor(private profileService: ProfileService) {}

  @Get('me')
  @UseGuards(AuthGuard)
  async getMyProfile(@Request() req: any) {
    return this.profileService.getProfile(req.user.id);
  }

  @Get(':userId')
  async getPublicProfile(@Param('userId') userId: string) {
    return this.profileService.getProfile(userId);
  }

  @Put('me')
  @UseGuards(AuthGuard)
  async updateMyProfile(
    @Request() req: any,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profileService.updateProfile(req.user.id, dto);
  }
}