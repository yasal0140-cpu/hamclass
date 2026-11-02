import { Controller, Post, Body, Get, Param, UseGuards } from '@nestjs/common';
import NotificationService from './notification.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('notifications')
export default class NotificationController {
  constructor(private notificationService: NotificationService) {}

  @Post()
  @UseGuards(AuthGuard)
  async create(
    @Body()
    body: {
      userId: string;
      type: string;
      title: string;
      message: string;
    },
  ) {
    return this.notificationService.create(
      body.userId,
      body.type,
      body.title,
      body.message,
    );
  }

  @Post(':id/read')
  @UseGuards(AuthGuard)
  async markAsRead(@Param('id') notificationId: string) {
    return this.notificationService.markAsRead(notificationId);
  }

  @Get('unread/:userId')
  @UseGuards(AuthGuard)
  async getUnread(@Param('userId') userId: string) {
    return this.notificationService.getUnread(userId);
  }

  @Get('/:userId')
  @UseGuards(AuthGuard)
  async getAll(@Param('userId') userId: string) {
    return this.notificationService.getAll(userId);
  }
}
