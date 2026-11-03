"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayoutService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const ledger_posting_service_1 = require("../ledger/ledger-posting.service");
const payout_request_machine_1 = require("./payout-request.machine");
let PayoutService = class PayoutService {
    constructor(prisma, ledgerPosting) {
        this.prisma = prisma;
        this.ledgerPosting = ledgerPosting;
    }
    async reserve(userId, payoutAccountId, amount, idempotencyKey) {
        if (!Number.isSafeInteger(amount) ||
            amount <= 0 ||
            !idempotencyKey.trim()) {
            throw new common_1.BadRequestException('Invalid payout reservation');
        }
        return this.prisma.$transaction(async (transaction) => {
            const user = await transaction.user.findUnique({
                where: { id: userId },
                select: {
                    status: true,
                    emailVerified: true,
                    adultConfirmedAt: true,
                    deletedAt: true,
                },
            });
            if (!user ||
                user.status !== 'active' ||
                user.deletedAt ||
                !user.emailVerified ||
                !user.adultConfirmedAt) {
                throw new common_1.BadRequestException('An active, verified account is required for payouts');
            }
            const existing = await transaction.payoutRequest.findUnique({
                where: { idempotencyKey },
            });
            if (existing) {
                if (existing.userId !== userId ||
                    existing.payoutAccountId !== payoutAccountId ||
                    existing.amount !== amount) {
                    throw new common_1.BadRequestException('Payout idempotency key was reused with different details');
                }
                return existing;
            }
            const transition = (0, payout_request_machine_1.transitionPayoutRequest)('new', 'reserve', 'tutor');
            const payoutAccount = await transaction.payoutAccount.findFirst({
                where: { id: payoutAccountId, userId, status: 'active' },
            });
            if (!payoutAccount) {
                throw new common_1.BadRequestException('Payout account not found or inactive');
            }
            const withdrawableCode = `tutor_withdrawable:${userId}`;
            await transaction.$queryRaw `
          SELECT "id" FROM "LedgerAccount" WHERE "code" = ${withdrawableCode} FOR UPDATE
        `;
            const ledgerAccount = await transaction.ledgerAccount.findUnique({
                where: { code: withdrawableCode },
                select: { id: true },
            });
            if (!ledgerAccount) {
                throw new common_1.BadRequestException('No withdrawable balance is available');
            }
            const totals = await transaction.ledgerPosting.aggregate({
                where: { accountId: ledgerAccount.id },
                _sum: { debit: true, credit: true },
            });
            const available = (totals._sum.credit ?? 0) - (totals._sum.debit ?? 0);
            if (amount > available) {
                throw new common_1.BadRequestException('Payout exceeds withdrawable balance');
            }
            const request = await transaction.payoutRequest.create({
                data: {
                    userId,
                    payoutAccountId,
                    amount,
                    idempotencyKey,
                    status: transition.state,
                },
            });
            await this.ledgerPosting.postInTransaction(transaction, {
                idempotencyKey: `payout-reservation:${idempotencyKey}`,
                referenceType: 'payout-reservation',
                referenceId: request.id,
                actorId: userId,
                entries: [
                    {
                        accountCode: withdrawableCode,
                        accountType: 'liability',
                        userId,
                        debit: amount,
                        credit: 0,
                    },
                    {
                        accountCode: `payouts:${userId}`,
                        accountType: 'liability',
                        userId,
                        debit: 0,
                        credit: amount,
                    },
                ],
            });
            return request;
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
    }
};
exports.PayoutService = PayoutService;
exports.PayoutService = PayoutService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ledger_posting_service_1.LedgerPostingService])
], PayoutService);
//# sourceMappingURL=payout.service.js.map