import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import UniversityService from './university.service';
import {
  CreateUniversityDto,
  SuggestUniversityDto,
  MergeUniversityDto,
} from './dto/create-university.dto';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { RateLimit } from '../security/rate-limit.decorator';

@Controller('universities')
export default class UniversityController {
  constructor(private universityService: UniversityService) {}

  @Get()
  @RateLimit({ name: 'search:universities', limit: 120, windowMs: 60_000 })
  async listUniversities(@Query('search') search?: string) {
    return this.universityService.listUniversities(search);
  }

  @Get('suggestions')
  @UseGuards(AuthGuard, AdminGuard)
  async listSuggestions(@Request() req: any) {
    return this.universityService.listSuggestions(req.user.roles);
  }

  @Get(':id')
  async getUniversity(@Param('id', ParseUUIDPipe) id: string) {
    return this.universityService.getUniversity(id);
  }

  @Post()
  @UseGuards(AuthGuard, AdminGuard)
  async createUniversity(
    @Body() dto: CreateUniversityDto,
    @Request() req: any,
  ) {
    return this.universityService.createUniversity(
      dto,
      req.user.id,
      req.user.roles,
    );
  }

  @Post('suggest')
  @UseGuards(AuthGuard)
  async suggestUniversity(
    @Body() dto: SuggestUniversityDto,
    @Request() req: any,
  ) {
    return this.universityService.suggestUniversity(dto, req.user.id);
  }

  @Post('suggestions/:id/approve')
  @UseGuards(AuthGuard, AdminGuard)
  async approveSuggestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ) {
    return this.universityService.approveSuggestion(
      id,
      req.user.id,
      req.user.roles,
    );
  }

  @Post('suggestions/:id/reject')
  @UseGuards(AuthGuard, AdminGuard)
  async rejectUniversity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
    @Request() req: any,
  ) {
    return this.universityService.rejectSuggestion(
      id,
      req.user.id,
      body.reason,
      req.user.roles,
    );
  }

  @Post(':id/merge')
  @UseGuards(AuthGuard, AdminGuard)
  async mergeUniversity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MergeUniversityDto,
    @Request() req: any,
  ) {
    return this.universityService.mergeUniversities(
      id,
      dto.targetId,
      req.user.id,
      req.user.roles,
      dto.reason,
    );
  }
}
