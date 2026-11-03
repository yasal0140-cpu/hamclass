import { Module } from '@nestjs/common';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { PrismaService } from '../prisma/prisma.service';
import { PayoutService } from './payout.service';

@Module({
  providers: [PayoutService, LedgerPostingService, PrismaService],
  exports: [PayoutService],
})
export class PayoutModule {}
