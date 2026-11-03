import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import AdminService from './admin.service';
import { AuthGuard } from '../auth/auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermissions } from '../auth/permissions.decorator';

@Controller('admin')
@UseGuards(AuthGuard, PermissionGuard)
export default class AdminController {
  constructor(private adminService: AdminService) {}

  @Post('users/:id/suspend')
  @RequirePermissions('users:suspend')
  async suspendUser(
    @Param('id') userId: string,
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
  async activateUser(@Param('id') userId: string, @Request() request: any) {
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
  async setCommission(@Body() body: { rate: number }, @Request() request: any) {
    return this.adminService.setCommissionRate(body.rate, request.user.roles);
  }

  @Post('ads/:id/disable')
  @RequirePermissions('ads:moderate')
  async disableAd(@Param('id') adId: string, @Request() request: any) {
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
