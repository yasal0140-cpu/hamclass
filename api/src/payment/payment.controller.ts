import {
  Controller,
  Post,
  Body,
  Get,
  Headers,
  HttpCode,
  Param,
  UnauthorizedException,
  UseGuards,
  Request,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import PaymentService from './payment.service';
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { RecentAuthGuard } from '../auth/recent-auth.guard';
import { RateLimit } from '../security/rate-limit.decorator';
import { webhookSecretMatches } from '../security/webhook-secret';
import CreatePaymentDto, {
  ConfirmPaymentDto,
  SubmitManualCardPaymentDto,
} from './dtos/create-payment.dto';
import { PaymentWebhookDto } from './dtos/payment-webhook.dto';

@Controller('payments')
export default class PaymentController {
  constructor(private paymentService: PaymentService) {}

  @Post()
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'payments:create', limit: 30, windowMs: 60_000 })
  async create(@Body() body: CreatePaymentDto, @Request() req: any) {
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

  @Post('manual-card')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'payments:manual-card', limit: 30, windowMs: 60_000 })
  async submitManualCard(
    @Body() body: SubmitManualCardPaymentDto,
    @Request() req: any,
  ) {
    return this.paymentService.submitManualCardPayment({
      bookingId: body.bookingId,
      trackingCode: body.trackingCode,
      actorId: req.user.id,
    });
  }

  @Get('mine')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findMine(@Request() req: any) {
    return this.paymentService.listMyPayments(req.user.id);
  }

  @Get(':id')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findOne(
    @Param('id', ParseUUIDPipe) paymentId: string,
    @Request() req: any,
  ) {
    return this.paymentService.findById(paymentId, req.user.id, req.user.roles);
  }

  @Get('booking/:bookingId')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async findByBooking(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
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
  @RateLimit({ name: 'payments:confirm', limit: 30, windowMs: 60_000 })
  async confirm(
    @Param('id', ParseUUIDPipe) paymentId: string,
    @Body() body: ConfirmPaymentDto,
    @Request() req: any,
  ) {
    return this.paymentService.confirmPayment(
      paymentId,
      body.providerRef,
      undefined,
      undefined,
      req.user.id,
    );
  }

  @Post(':id/simulate')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'payments:simulate', limit: 30, windowMs: 60_000 })
  async simulate(
    @Param('id', ParseUUIDPipe) paymentId: string,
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
  @RateLimit({ name: 'payments:release', limit: 30, windowMs: 60_000 })
  async release(
    @Param('id', ParseUUIDPipe) paymentId: string,
    @Request() req: any,
  ) {
    return this.paymentService.releasePayment(
      paymentId,
      req.user.id,
      req.user.roles ?? [],
    );
  }

  @Post(':id/refund')
  @UseGuards(AuthGuard, VerifiedUserGuard, RecentAuthGuard)
  @RateLimit({ name: 'payments:refund', limit: 10, windowMs: 60_000 })
  async refund(
    @Param('id', ParseUUIDPipe) paymentId: string,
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
  @HttpCode(200)
  @RateLimit({ name: 'payments:webhook', limit: 120, windowMs: 60_000 })
  async webhook(
    @Body() body: PaymentWebhookDto,
    @Headers('x-payment-webhook-secret') secret?: string,
  ) {
    if (!webhookSecretMatches(secret, 'PAYMENT_WEBHOOK_SECRET')) {
      throw new UnauthorizedException('Invalid payment webhook secret');
    }
    return this.paymentService.handleWebhook(
      body.provider,
      body.providerRef,
      body.status,
      body.gatewayFee,
      body.idempotencyKey,
    );
  }
}
