import { getRequiredJwtSecret } from './jwt-secret';
import {
  DEFAULT_SUPPORT_EMAIL,
  getSupportEmail,
  isEmailDeliveryConfigured,
  isEmailVerificationRequired,
  treatEmailAsVerified,
} from './demo-flags';

export {
  DEFAULT_SUPPORT_EMAIL,
  getSupportEmail,
  isEmailDeliveryConfigured,
  isEmailVerificationRequired,
  treatEmailAsVerified,
};

export default {
  port: process.env.PORT || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: getRequiredJwtSecret(process.env.JWT_SECRET),
  jwtExpiration: process.env.JWT_EXPIRATION || '1d',
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  paymentProvider: process.env.PAYMENT_PROVIDER || 'fake',
  requireEmailVerification: isEmailVerificationRequired(),
  supportEmail: getSupportEmail(),
  apiUrl: process.env.API_URL || 'http://localhost:3000',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
};
