import { Controller, Get } from '@nestjs/common';
import {
  DEFAULT_CARD_HOLDER_NAME,
  DEFAULT_CARD_NUMBER,
  DEFAULT_SUPPORT_EMAIL,
  getCardHolderName,
  getCardNumber,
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
      cardNumber: getCardNumber() || DEFAULT_CARD_NUMBER,
      cardHolderName: getCardHolderName() || DEFAULT_CARD_HOLDER_NAME,
    };
  }
}
