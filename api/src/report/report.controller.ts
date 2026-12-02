import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import ReportService from './report.service';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { CreateReportDto } from './dto/create-report.dto';
import { RateLimit } from '../security/rate-limit.decorator';

@Controller('reports')
export default class ReportController {
  constructor(private reportService: ReportService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'reports:create', limit: 20, windowMs: 60 * 60_000 })
  async create(@Body() body: CreateReportDto, @Request() req: any) {
    return this.reportService.create(req.user.id, body);
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  async getMine(@Request() req: any) {
    return this.reportService.getMyReports(req.user.id);
  }
}
