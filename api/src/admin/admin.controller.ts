import { Controller, Post, Body, Get, Param, UseGuards } from '@nestjs/common';
import AdminService from './admin.service';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';

@Controller('api/admin')
@UseGuards(AuthGuard, AdminGuard)
export default class AdminController {
  constructor(private adminService: AdminService) {}

  @Post('users/:id/suspend')
  async suspendUser(@Param('id') userId: string) {
    return this.adminService.suspendUser(userId);
  }

  @Post('users/:id/activate')
  async activateUser(@Param('id') userId: string) {
    return this.adminService.activateUser(userId);
  }

  @Get('users')
  async getAllUsers() {
    return this.adminService.getAllUsers();
  }

  @Post('commission')
  async setCommission(@Body() body: { rate: number }) {
    return this.adminService.setCommissionRate(body.rate);
  }

  @Post('ads/:id/disable')
  async disableAd(@Param('id') adId: string) {
    return this.adminService.disableAd(adId);
  }

  @Get('reports')
  async getReports() {
    return this.adminService.getReports();
  }

  @Get('bookings')
  async getAllBookings() {
    return this.adminService.getAllBookings();
  }

  @Get('payments')
  async getAllPayments() {
    return this.adminService.getAllPayments();
  }

  @Get('metrics/pilot')
  async getPilotMetrics() {
    return this.adminService.getPilotMetrics();
  }
}