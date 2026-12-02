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
import { AuthGuard } from '../auth/auth.guard';
import { VerifiedUserGuard } from '../auth/verified-user.guard';
import { FinanceAdminGuard } from '../auth/finance-admin.guard';
import { RecentAuthGuard } from '../auth/recent-auth.guard';
import { AuditService } from '../audit/audit.service';
import { PayoutService } from './payout.service';
import { RateLimit } from '../security/rate-limit.decorator';

@Controller('payouts')
export default class PayoutController {
  constructor(
    private payoutService: PayoutService,
    private audit: AuditService,
  ) {}

  @Post('accounts')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'payouts:accounts', limit: 20, windowMs: 60 * 60_000 })
  async createPayoutAccount(
    @Body()
    body: { provider: string; reference: string; accountHolderName: string },
    @Request() req: any,
  ) {
    return this.payoutService.createPayoutAccount(req.user.id, body);
  }

  @Get('accounts')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async getPayoutAccounts(@Request() req: any) {
    return this.payoutService.getPayoutAccounts(req.user.id);
  }

  @Post('accounts/:id/verify')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async verifyPayoutAccount(
    @Param('id') accountId: string,
    @Request() req: any,
  ) {
    return this.payoutService.verifyPayoutAccount(
      accountId,
      req.user.id,
      req.user.roles,
    );
  }

  @Post('reserve')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  @RateLimit({ name: 'payouts:reserve', limit: 30, windowMs: 60_000 })
  async reservePayout(
    @Body()
    body: { payoutAccountId: string; amount: number; idempotencyKey: string },
    @Request() req: any,
  ) {
    return this.payoutService.reserve(
      req.user.id,
      body.payoutAccountId,
      body.amount,
      body.idempotencyKey,
    );
  }

  @Get('balance')
  @UseGuards(AuthGuard, VerifiedUserGuard)
  async getBalance(@Request() req: any) {
    return this.payoutService.getTutorBalances(req.user.id);
  }

  // Finance admin endpoints
  @Get('finance/reconciliation')
  @UseGuards(AuthGuard, FinanceAdminGuard)
  async getReconciliation(@Request() req: any, @Query('date') date?: string) {
    const reportDate = date ? new Date(date) : new Date();
    const result = await this.payoutService.getReconciliationReport(reportDate);
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.reconciliation.view',
      details: JSON.stringify({ date: reportDate.toISOString().slice(0, 10) }),
    });
    return result;
  }

  @Get('finance/requests')
  @UseGuards(AuthGuard, FinanceAdminGuard)
  async getPayoutRequests(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const skip = (parseInt(page ?? '1', 10) - 1) * parseInt(limit ?? '20', 10);
    const take = Math.min(parseInt(limit ?? '20', 10), 100);

    const where = status ? { status } : {};

    const [requests, total] = await Promise.all([
      this.payoutService['prisma'].payoutRequest.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
          payoutAccount: true,
        },
      }),
      this.payoutService['prisma'].payoutRequest.count({ where }),
    ]);

    return {
      data: requests,
      total,
      page: parseInt(page ?? '1', 10),
      limit: take,
      totalPages: Math.ceil(total / take),
    };
  }

  @Post('finance/requests/:id/approve')
  @UseGuards(AuthGuard, FinanceAdminGuard, RecentAuthGuard)
  async approvePayout(@Param('id') requestId: string, @Request() req: any) {
    const result = await this.payoutService.approvePayout(
      requestId,
      req.user.id,
      req.user.roles,
    );
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.payout.approve',
      targetType: 'payout',
      targetId: requestId,
    });
    return result;
  }

  @Post('finance/requests/:id/reject')
  @UseGuards(AuthGuard, FinanceAdminGuard, RecentAuthGuard)
  async rejectPayout(
    @Param('id') requestId: string,
    @Body() body: { reason: string },
    @Request() req: any,
  ) {
    const result = await this.payoutService.rejectPayout(
      requestId,
      req.user.id,
      body.reason,
      req.user.roles,
    );
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.payout.reject',
      targetType: 'payout',
      targetId: requestId,
      details: JSON.stringify({ reason: body.reason?.slice(0, 200) }),
    });
    return result;
  }

  @Post('finance/requests/:id/start')
  @UseGuards(AuthGuard, FinanceAdminGuard, RecentAuthGuard)
  async startPayout(@Param('id') requestId: string, @Request() req: any) {
    const result = await this.payoutService.startPayoutProcessing(
      requestId,
      req.user.id,
      req.user.roles,
    );
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.payout.start',
      targetType: 'payout',
      targetId: requestId,
    });
    return result;
  }

  @Post('finance/requests/:id/complete')
  @UseGuards(AuthGuard, FinanceAdminGuard, RecentAuthGuard)
  async completePayout(
    @Param('id') requestId: string,
    @Body() body: { providerRef: string },
    @Request() req: any,
  ) {
    const result = await this.payoutService.completePayout(
      requestId,
      req.user.id,
      body.providerRef,
      req.user.roles,
    );
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.payout.complete',
      targetType: 'payout',
      targetId: requestId,
    });
    return result;
  }

  @Post('finance/requests/:id/cancel')
  @UseGuards(AuthGuard, FinanceAdminGuard, RecentAuthGuard)
  async cancelPayout(@Param('id') requestId: string, @Request() req: any) {
    const result = await this.payoutService.cancelPayout(
      requestId,
      req.user.id,
      req.user.roles,
    );
    await this.audit.record({
      actorId: req.user.id,
      action: 'finance.payout.cancel',
      targetType: 'payout',
      targetId: requestId,
    });
    return result;
  }
}
