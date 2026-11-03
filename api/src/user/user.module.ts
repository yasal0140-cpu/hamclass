import { Module } from '@nestjs/common';
import UserController from './user.controller';
import UserService from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import EmailVerificationModule from '../email-verification/email-verification.module';
import AuthModule from '../auth/auth.module';
import { PasswordResetService } from '../auth/password-reset.service';

@Module({
  controllers: [UserController],
  providers: [UserService, PasswordResetService, PrismaService],
  exports: [UserService],
  imports: [AuthModule, EmailVerificationModule],
})
export default class UserModule {}
