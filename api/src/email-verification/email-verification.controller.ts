import {
  Controller,
  Post,
  Body,
  Get,
  Query,
  Req,
} from '@nestjs/common';
import EmailVerificationService from './email-verification.service';
import { IsEmail } from 'class-validator';

class ResendVerificationDto {
  @IsEmail()
  email!: string;
}

@Controller('email-verification')
export default class EmailVerificationController {
  constructor(private emailVerificationService: EmailVerificationService) {}

  @Post('verify')
  async verify(@Query('token') token: string) {
    return this.emailVerificationService.verifyToken(token);
  }

  @Post('resend')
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
