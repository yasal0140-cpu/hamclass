import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { RecentAuthGuard } from '../auth/recent-auth.guard';
import { SettingsService } from './settings.service';

class ChangeSettingDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  value!: string;

  @IsOptional()
  @IsString()
  effectiveAt?: string;
}

class RejectSettingDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

@Controller('admin/settings')
@UseGuards(AuthGuard, PermissionGuard)
export default class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions('settings:read')
  async list() {
    await this.settings.ensureDefaults();
    const [versions, effective] = await Promise.all([
      this.settings.list(),
      this.settings.getEffective(),
    ]);
    return {
      versions,
      effective,
      mfaNote:
        'MFA is out of scope for this course project; sensitive actions require recent password confirmation instead.',
    };
  }

  @Get('effective')
  @RequirePermissions('settings:read')
  async effective() {
    return this.settings.getEffective();
  }

  @Post()
  @RequirePermissions('settings:manage')
  @UseGuards(RecentAuthGuard)
  async create(@Body() dto: ChangeSettingDto, @Request() request: any) {
    return this.settings.createChange({
      key: dto.key,
      value: dto.value,
      effectiveAt: dto.effectiveAt,
      actorId: request.user.id,
      roles: request.user.roles,
    });
  }

  @Post(':id/approve')
  @RequirePermissions('settings:approve')
  @UseGuards(RecentAuthGuard)
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() request: any,
  ) {
    return this.settings.approve(id, request.user.id, request.user.roles);
  }

  @Post(':id/reject')
  @RequirePermissions('settings:approve')
  @UseGuards(RecentAuthGuard)
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectSettingDto,
    @Request() request: any,
  ) {
    return this.settings.reject(
      id,
      request.user.id,
      request.user.roles,
      dto.reason,
    );
  }
}
