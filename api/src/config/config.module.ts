import { Module, Global } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import * as dotenv from 'dotenv';
import { getRequiredJwtSecret } from './jwt-secret';
import {
  getSupportEmail,
  isEmailVerificationRequired,
} from './demo-flags';
import PublicConfigController from './public-config.controller';

dotenv.config();

@Global()
@Module({
  imports: [NestConfigModule.forRoot({ isGlobal: true })],
  controllers: [PublicConfigController],
  providers: [
    {
      provide: 'APP_CONFIG',
      useValue: {
        port: process.env.PORT || 3000,
        databaseUrl: process.env.DATABASE_URL,
        jwtSecret: getRequiredJwtSecret(process.env.JWT_SECRET),
        jwtExpiration: process.env.JWT_EXPIRATION || '1d',
        bcryptSaltRounds: process.env.BCRYPT_SALT_ROUNDS || 10,
        paymentProvider: process.env.PAYMENT_PROVIDER || 'fake',
        requireEmailVerification: isEmailVerificationRequired(),
        supportEmail: getSupportEmail(),
        apiUrl: process.env.API_URL || 'http://localhost:3000',
        frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
      },
    },
  ],
  exports: ['APP_CONFIG'],
})
export default class ConfigModule {}
