import { Module } from '@nestjs/common';
import { EmailVerificationService } from './email-verification.service';
import { EmailVerificationController } from './email-verification.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [EmailVerificationController],
  providers: [EmailVerificationService, PrismaService],
  exports: [EmailVerificationService],
})
export default class EmailVerificationModule {}