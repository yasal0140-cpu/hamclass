import { Controller, Get } from '@nestjs/common';
import {
  DEFAULT_SUPPORT_EMAIL,
  getSupportEmail,
  isEmailDeliveryConfigured,
  isEmailVerificationRequired,
} from './demo-flags';

@Controller('config')
export default class PublicConfigController {
  @Get('public')
  getPublicConfig() {
    return {
      requireEmailVerification: isEmailVerificationRequired(),
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      supportEmail: getSupportEmail() || DEFAULT_SUPPORT_EMAIL,
    };
  }
}
