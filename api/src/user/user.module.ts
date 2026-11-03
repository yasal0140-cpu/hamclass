import { Module } from '@nestjs/common';
import UserController from './user.controller';
import UserService from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import EmailVerificationModule from '../email-verification/email-verification.module';
import AuthModule from '../auth/auth.module';

@Module({
  controllers: [UserController],
  providers: [UserService, PrismaService],
  exports: [UserService],
  imports: [AuthModule, EmailVerificationModule],
})
export default class UserModule {}
