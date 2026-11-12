import { Module } from '@nestjs/common';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { PrismaService } from '../prisma/prisma.service';
import { PayoutService } from './payout.service';
import PayoutController from './payout.controller';

@Module({
  controllers: [PayoutController],
  providers: [PayoutService, LedgerPostingService, PrismaService],
  exports: [PayoutService],
})
export class PayoutModule {}
