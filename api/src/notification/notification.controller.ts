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
    @Request() request: any,
  ) {
    return this.notificationService.create(
      request.user.id,
      body.type,
      body.title,
      body.message,
    );
  }

  @Post(':id/read')
  @UseGuards(AuthGuard)
  async markAsRead(
    @Param('id', ParseUUIDPipe) notificationId: string,
    @Request() request: any,
  ) {
    return this.notificationService.markAsRead(notificationId, request.user.id);
  }

  @Get('unread')
  @UseGuards(AuthGuard)
  async getUnread(@Request() request: any) {
    return this.notificationService.getUnread(request.user.id);
  }

  @Get()
  @UseGuards(AuthGuard)
  async getAll(@Request() request: any) {
    return this.notificationService.getAll(request.user.id);
  }
}
