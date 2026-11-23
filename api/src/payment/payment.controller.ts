import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import PaymentService from './payment.service';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { RecentAuthGuard } from '../auth/recent-auth.guard';

@Controller('payments')
export default class PaymentController {
  constructor(private paymentService: PaymentService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async create(@Body() body: any, @Request() req: any) {
    return this.paymentService.createPayment({
      bookingId: body.bookingId,
      resourceOrderId: body.resourceOrderId,
      type: body.type,
      amount: body.amount,
      commission: body.commission,
      tutorShare: body.tutorShare,
      provider: 'fake',
      actorId: req.user.id,
      idempotencyKey: body.idempotencyKey,
    });
  }

  @Get(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findOne(@Param('id') paymentId: string, @Request() req: any) {
    return this.paymentService.findById(paymentId, req.user.id, req.user.roles);
  }

  @Get('booking/:bookingId')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findByBooking(
    @Param('bookingId') bookingId: string,
    @Request() req: any,
  ) {
    return this.paymentService.findByBooking(
      bookingId,
      req.user.id,
      req.user.roles,
    );
  }

  @Post(':id/confirm')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async confirm(
    @Param('id') paymentId: string,
    @Body() body: { providerRef: string; gatewayFee?: number },
    @Request() req: any,
  ) {
    return this.paymentService.confirmPayment(
      paymentId,
      body.providerRef,
      body.gatewayFee,
      undefined,
      req.user.id,
    );
  }

  @Post(':id/simulate')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async simulate(
    @Param('id') paymentId: string,
    @Body()
    body: {
      scenario:
        | 'success'
        | 'cancel'
        | 'failure'
        | 'delayed'
        | 'duplicate'
        | 'refund'
        | 'payout';
    },
    @Request() req: any,
  ) {
    return this.paymentService.simulatePayment(
      paymentId,
      body.scenario,
      req.user.id,
    );
  }

  @Post(':id/release')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async release(@Param('id') paymentId: string, @Request() req: any) {
    return this.paymentService.releasePayment(
      paymentId,
      req.user.id,
      req.user.roles ?? [],
    );
  }

  @Post(':id/refund')
  @UseGuards(AuthGuard, VerifiedUserGuard, RecentAuthGuard)
  async refund(
    @Param('id') paymentId: string,
    @Body() body: { refundAmount: number },
    @Request() req: any,
  ) {
    return this.paymentService.refundPayment(
      paymentId,
      body.refundAmount,
      req.user.id,
      req.user.roles ?? [],
    );
  }

  @Post('webhook')
  async webhook(
    @Body()
    body: {
      provider: string;
      providerRef: string;
      status: string;
      gatewayFee?: number;
      idempotencyKey?: string;
    },
  ) {
    return this.paymentService.handleWebhook(
      body.provider,
      body.providerRef,
      body.status,
      body.gatewayFee,
      body.idempotencyKey,
    );
  }
}
