import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { EmailPreferencesService } from './email-preferences.service';

class UpdateEmailPreferenceDto {
  @IsString()
  @MaxLength(40)
  category!: string;

  @IsBoolean()
  enabled!: boolean;
}

class UnsubscribeDto {
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  token?: string;
}

@Controller('email-preferences')
export default class EmailPreferencesController {
  constructor(private readonly preferences: EmailPreferencesService) {}

  @Get()
  @UseGuards(AuthGuard)
  async list(@Request() request: any) {
    return this.preferences.listForUser(request.user.id);
  }

  @Patch()
  @UseGuards(AuthGuard)
  async update(
    @Request() request: any,
    @Body() body: UpdateEmailPreferenceDto,
  ) {
    return this.preferences.update(
      request.user.id,
      body.category,
      body.enabled,
    );
  }

  @Post('unsubscribe')
  @HttpCode(200)
  async unsubscribe(
    @Query('token') queryToken?: string,
    @Body() body?: UnsubscribeDto,
  ) {
    return this.preferences.unsubscribe(body?.token || queryToken);
  }
}
