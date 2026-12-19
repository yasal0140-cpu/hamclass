import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import PaymentController from './payment.controller';
import PaymentService from './payment.service';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
import { NextPayAdapter } from './nextpay.adapter';
import { FakePaymentAdapter } from './fake-payment.adapter';
import { ManualCardPaymentAdapter } from './manual-card-payment.adapter';
import { PaymentProviderFactory } from './payment-provider.factory';

@Module({
  imports: [HttpModule],
  controllers: [PaymentController],
  providers: [
    PaymentService,
    PrismaService,
    LedgerPostingService,
    NextPayAdapter,
    FakePaymentAdapter,
    ManualCardPaymentAdapter,
    PaymentProviderFactory,
  ],
  exports: [PaymentService, PaymentProviderFactory],
})
export default class PaymentModule {}
