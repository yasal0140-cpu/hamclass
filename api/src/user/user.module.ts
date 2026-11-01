import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import UserController from './user.controller';
import UserService from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import JwtStrategy from '../auth/jwt.strategy';
import EmailVerificationModule from '../email-verification/email-verification.module';
import { getRequiredJwtSecret } from '../config/jwt-secret';

@Module({
  controllers: [UserController],
  providers: [UserService, PrismaService, JwtStrategy],
  exports: [UserService],
  imports: [
    JwtModule.register({
      secret: getRequiredJwtSecret(process.env.JWT_SECRET),
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '1d' },
    }),
    EmailVerificationModule,
  ],
})
export default class UserModule {}