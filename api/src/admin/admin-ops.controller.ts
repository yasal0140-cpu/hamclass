import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { RecentAuthGuard } from '../auth/recent-auth.guard';
import AdminOpsService from './admin-ops.service';

class UserNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}

class ChangeRoleDto {
  @IsString()
  @IsIn(['moderator', 'support', 'finance-admin', 'super-admin'])
  role!: string;
}

class AliasDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;
}

class RejectManualCardPaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

function pageNumber(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

@Controller('admin')
@UseGuards(AuthGuard, PermissionGuard)
export default class AdminOpsController {
  constructor(private readonly ops: AdminOpsService) {}

  // ---------------------------------------------------------------- users

  @Get('users/search')
  @RequirePermissions('users:read')
  async searchUsers(
    @Query('q') query?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.searchUsers(query, pageNumber(limit, 25));
  }

  @Get('users/:id/profile')
  @RequirePermissions('users:read')
  async userProfile(
    @Param('id', ParseUUIDPipe) userId: string,
    @Request() request: any,
  ) {
    return this.ops.getUserProfile(userId, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('users/:id/notes')
  @RequirePermissions('users:read')
  async userNotes(
    @Param('id', ParseUUIDPipe) userId: string,
    @Request() request: any,
  ) {
    return this.ops.listUserNotes(userId, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('users/:id/notes')
  @RequirePermissions('users:note')
  async addNote(
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UserNoteDto,
    @Request() request: any,
  ) {
    return this.ops.addUserNote(userId, dto.body, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('users/:id/role')
  @RequirePermissions('roles:manage')
  @UseGuards(RecentAuthGuard)
  async changeRole(
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: ChangeRoleDto,
    @Request() request: any,
  ) {
    return this.ops.changeUserRole(userId, dto.role, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  // ---------------------------------------------------------------- audit

  @Get('audit')
  @RequirePermissions('audit:read')
  async audit(
    @Request() request: any,
    @Query('limit') limit?: string,
    @Query('action') action?: string,
  ) {
    return this.ops.listAudit(
      { id: request.user.id, roles: request.user.roles ?? [] },
      { limit: pageNumber(limit, 100), action },
    );
  }

  // --------------------------------------------------------------- queues

  @Get('queues/ads')
  @RequirePermissions('ads:moderate')
  async adQueue() {
    return this.ops.getAdQueue();
  }

  @Get('queues/resources')
  @RequirePermissions('resources:moderate')
  async resourceQueue() {
    return this.ops.getResourceQueue();
  }

  @Get('queues/reviews')
  @RequirePermissions('reviews:moderate')
  async reviewQueue() {
    return this.ops.getReviewQueue();
  }

  // -------------------------------------------------------------- finance

  @Get('finance/summary')
  @RequirePermissions('finance:read')
  async financeSummary(@Request() request: any) {
    return this.ops.getFinanceSummary({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('finance/transactions')
  @RequirePermissions('finance:read')
  async transactions(
    @Request() request: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.getTransactions(
      { id: request.user.id, roles: request.user.roles ?? [] },
      pageNumber(page, 1),
      pageNumber(limit, 25),
    );
  }

  @Get('finance/ledger')
  @RequirePermissions('finance:read')
  async ledger(
    @Request() request: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.getLedger(
      { id: request.user.id, roles: request.user.roles ?? [] },
      pageNumber(page, 1),
      pageNumber(limit, 25),
    );
  }

  @Get('finance/reconciliation')
  @RequirePermissions('finance:read')
  async reconciliation(
    @Request() request: any,
    @Query('date') date?: string,
  ) {
    return this.ops.getReconciliation(
      { id: request.user.id, roles: request.user.roles ?? [] },
      date,
    );
  }

  @Get('finance/disputes')
  @RequirePermissions('finance:read')
  async disputes(@Request() request: any) {
    return this.ops.getDisputes({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('finance/refunds')
  @RequirePermissions('finance:read')
  async refunds(@Request() request: any) {
    return this.ops.getRefunds({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('finance/payouts')
  @RequirePermissions('finance:read')
  async payouts(@Request() request: any) {
    return this.ops.getPayouts({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('finance/manual-card')
  @RequirePermissions('finance:read')
  async manualCardPayments(@Request() request: any) {
    return this.ops.getManualCardPayments({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('finance/manual-card/:paymentId/confirm')
  @RequirePermissions('payouts:manage')
  @UseGuards(RecentAuthGuard)
  async confirmManualCardPayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Request() request: any,
  ) {
    return this.ops.confirmManualCardPayment(paymentId, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('finance/manual-card/:paymentId/reject')
  @RequirePermissions('payouts:manage')
  @UseGuards(RecentAuthGuard)
  async rejectManualCardPayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: RejectManualCardPaymentDto,
    @Request() request: any,
  ) {
    return this.ops.rejectManualCardPayment(paymentId, dto?.reason, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  // ---------------------------------------------------------------- email

  @Get('analytics/funnel')
  @RequirePermissions('analytics:read')
  async analyticsFunnel(
    @Request() request: any,
    @Query('days') days?: string,
  ) {
    return this.ops.getAnalyticsFunnel(
      { id: request.user.id, roles: request.user.roles ?? [] },
      pageNumber(days, 30),
    );
  }

  @Get('ops/outcomes')
  @RequirePermissions('ops:read')
  async operationalOutcomes(
    @Request() request: any,
    @Query('days') days?: string,
  ) {
    return this.ops.getOperationalOutcomes(
      { id: request.user.id, roles: request.user.roles ?? [] },
      pageNumber(days, 7),
    );
  }

  @Get('outbox')
  @RequirePermissions('email:manage')
  async outbox(
    @Request() request: any,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ops.getOutbox(
      { id: request.user.id, roles: request.user.roles ?? [] },
      status,
      pageNumber(limit, 50),
    );
  }

  @Get('outbox/templates')
  @RequirePermissions('email:manage')
  async listEmailTemplates(@Request() request: any) {
    return this.ops.listEmailTemplates({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Get('outbox/templates/:template/preview')
  @RequirePermissions('email:manage')
  async previewEmail(
    @Param('template') template: string,
    @Request() request: any,
  ) {
    return this.ops.previewEmail(template, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('outbox/process')
  @RequirePermissions('email:manage')
  async processOutbox(@Request() request: any) {
    return this.ops.processOutbox({
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Post('outbox/:id/retry')
  @RequirePermissions('email:manage')
  async retryOutbox(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() request: any,
  ) {
    return this.ops.retryOutboxMessage(id, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  // -------------------------------------------------------------- exports

  @Get('exports/:type')
  @RequirePermissions('exports:finance', 'exports:all')
  @UseGuards(RecentAuthGuard)
  async export(@Param('type') type: string, @Request() request: any) {
    return this.ops.export(type, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  // ---------------------------------------------------------- universities

  @Post('universities/:id/aliases')
  @RequirePermissions('universities:manage')
  async addAlias(
    @Param('id', ParseUUIDPipe) universityId: string,
    @Body() dto: AliasDto,
    @Request() request: any,
  ) {
    return this.ops.addAlias(universityId, dto.name, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }

  @Delete('universities/aliases/:id')
  @RequirePermissions('universities:manage')
  async removeAlias(
    @Param('id', ParseUUIDPipe) aliasId: string,
    @Request() request: any,
  ) {
    return this.ops.removeAlias(aliasId, {
      id: request.user.id,
      roles: request.user.roles ?? [],
    });
  }
}
