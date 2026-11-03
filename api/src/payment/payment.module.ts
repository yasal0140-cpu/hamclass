import { Module } from '@nestjs/common';
import PaymentController from './payment.controller';
import PaymentService from './payment.service';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';

@Module({
  controllers: [PaymentController],
  providers: [PaymentService, PrismaService, LedgerPostingService],
  exports: [PaymentService],
})
export default class PaymentModule {}
