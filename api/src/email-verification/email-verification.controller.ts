import {
  Controller,
  Post,
  Get,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import EmailVerificationService from './email-verification.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('email-verification')
export default class EmailVerificationController {
  constructor(private emailVerificationService: EmailVerificationService) {}

  @Post('verify')
  async verify(@Query('token') token: string) {
    return this.emailVerificationService.verifyToken(token);
  }

  @Post('resend')
  @UseGuards(AuthGuard)
  async resend(@Request() req: any) {
    return this.emailVerificationService.resendVerification(req.user.id);
  }
}
