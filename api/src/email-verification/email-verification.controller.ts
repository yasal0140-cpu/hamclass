import { Controller, Post, Body, Get, Query, Req } from '@nestjs/common';
import EmailVerificationService from './email-verification.service';
import { IsEmail } from 'class-validator';
import { RateLimit } from '../security/rate-limit.decorator';

class ResendVerificationDto {
  @IsEmail()
  email!: string;
}

@Controller('email-verification')
export default class EmailVerificationController {
  constructor(private emailVerificationService: EmailVerificationService) {}

  @Post('verify')
  @RateLimit({ name: 'auth:email-verify', limit: 60, windowMs: 60 * 60_000 })
  async verify(@Query('token') token: string) {
    return this.emailVerificationService.verifyToken(token);
  }

  @Post('resend')
  @RateLimit({ name: 'auth:email-resend', limit: 10, windowMs: 60 * 60_000 })
  async resend(
    @Body() dto: ResendVerificationDto,
    @Req() request: { ip?: string },
  ) {
    return this.emailVerificationService.requestResend(
      dto.email,
      request.ip || 'unknown',
    );
  }
}
