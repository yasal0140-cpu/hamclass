import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';
import AdminService from './admin.service';
import { AuthGuard } from '../auth/auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { RecentAuthGuard } from '../auth/recent-auth.guard';

/**
 * Commission rate (percent) as an integer between 0 and 100. A validated DTO
 * is required here: an inline `{ rate: number }` type is invisible to the
 * global ValidationPipe, which let a wrong field name persist the literal
 * string "undefined" as the platform commission setting.
 */
class SetCommissionDto {
  @IsInt()
  @Min(0)
  @Max(100)
  rate!: number;
}

@Controller('admin')
@UseGuards(AuthGuard, PermissionGuard)
export default class AdminController {
  constructor(private adminService: AdminService) {}

  @Post('users/:id/suspend')
  @RequirePermissions('users:suspend')
  @UseGuards(RecentAuthGuard)
  async suspendUser(
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() body: { reason?: string } = {},
    @Request() request: any,
  ) {
    return this.adminService.suspendUser(
      userId,
      request.user.id,
      request.user.roles,
      body.reason,
    );
  }

  @Post('users/:id/activate')
  @RequirePermissions('users:activate')
  @UseGuards(RecentAuthGuard)
  async activateUser(
    @Param('id', ParseUUIDPipe) userId: string,
    @Request() request: any,
  ) {
    return this.adminService.activateUser(
      userId,
      request.user.id,
      request.user.roles,
    );
  }

  @Get('users')
  @RequirePermissions('users:read')
  async getAllUsers(@Request() request: any) {
    return this.adminService.getAllUsers(request.user.roles);
  }

  @Post('commission')
  @RequirePermissions('commission:manage')
  @UseGuards(RecentAuthGuard)
  async setCommission(@Body() body: SetCommissionDto, @Request() request: any) {
    return this.adminService.setCommissionRate(
      body.rate,
      request.user.id,
      request.user.roles,
    );
  }

  @Post('ads/:id/disable')
  @RequirePermissions('ads:moderate')
  async disableAd(
    @Param('id', ParseUUIDPipe) adId: string,
    @Request() request: any,
  ) {
    return this.adminService.disableAd(
      adId,
      request.user.id,
      request.user.roles,
    );
  }

  @Get('reports')
  @RequirePermissions('reports:read')
  async getReports(@Request() request: any) {
    return this.adminService.getReports(request.user.roles);
  }

  @Get('moderation/queue')
  @RequirePermissions('reports:read')
  async getModerationQueue(@Request() request: any) {
    return this.adminService.getModerationQueue(request.user.roles);
  }

  @Post('reports/:id/resolve')
  @RequirePermissions('reports:resolve')
  async resolveReport(
    @Param('id', ParseUUIDPipe) reportId: string,
    @Body() body: { resolutionNote?: string } = {},
    @Request() request: any,
  ) {
    return this.adminService.resolveReport(
      reportId,
      request.user.id,
      request.user.roles,
      body.resolutionNote,
    );
  }

  @Post('reports/:id/dismiss')
  @RequirePermissions('reports:resolve')
  async dismissReport(
    @Param('id', ParseUUIDPipe) reportId: string,
    @Body() body: { resolutionNote?: string } = {},
    @Request() request: any,
  ) {
    return this.adminService.dismissReport(
      reportId,
      request.user.id,
      request.user.roles,
      body.resolutionNote,
    );
  }

  @Get('reports/:id/history')
  @RequirePermissions('reports:read')
  async getReportHistory(
    @Param('id', ParseUUIDPipe) reportId: string,
    @Request() request: any,
  ) {
    return this.adminService.getReportHistory(reportId, request.user.roles);
  }

  @Post('reviews/:id/hide')
  @RequirePermissions('reviews:moderate')
  async hideReview(
    @Param('id', ParseUUIDPipe) reviewId: string,
    @Body() body: { reason?: string } = {},
    @Request() request: any,
  ) {
    return this.adminService.setReviewStatus(
      reviewId,
      'hide',
      request.user.id,
      request.user.roles,
      body.reason,
    );
  }

  @Post('reviews/:id/remove')
  @RequirePermissions('reviews:moderate')
  async removeReview(
    @Param('id', ParseUUIDPipe) reviewId: string,
    @Body() body: { reason?: string } = {},
    @Request() request: any,
  ) {
    return this.adminService.setReviewStatus(
      reviewId,
      'remove',
      request.user.id,
      request.user.roles,
      body.reason,
    );
  }

  @Post('reviews/:id/restore')
  @RequirePermissions('reviews:moderate')
  async restoreReview(
    @Param('id', ParseUUIDPipe) reviewId: string,
    @Request() request: any,
  ) {
    return this.adminService.setReviewStatus(
      reviewId,
      'restore',
      request.user.id,
      request.user.roles,
    );
  }

  @Get('bookings')
  @RequirePermissions('bookings:read')
  async getAllBookings(@Request() request: any) {
    return this.adminService.getAllBookings(request.user.roles);
  }

  @Get('payments')
  @RequirePermissions('payments:read')
  async getAllPayments(@Request() request: any) {
    return this.adminService.getAllPayments(request.user.roles);
  }

  @Get('metrics/pilot')
  @RequirePermissions('metrics:read')
  async getPilotMetrics(@Request() request: any) {
    return this.adminService.getPilotMetrics(request.user.roles);
  }
}
