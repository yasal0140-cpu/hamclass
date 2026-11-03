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
exports.LedgerPostingService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
let LedgerPostingService = class LedgerPostingService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async post(input) {
        this.validate(input);
        return this.prisma.$transaction((transaction) => this.postInTransaction(transaction, input), { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
    }
    async reverse(original, idempotencyKey, actorId) {
        return this.post({
            idempotencyKey,
            referenceType: 'reversal',
            referenceId: original.referenceId,
            actorId,
            entries: original.entries.map((entry) => ({
                ...entry,
                debit: entry.credit,
                credit: entry.debit,
            })),
        });
    }
    async postInTransaction(transaction, input) {
        this.validate(input);
        const existing = await transaction.ledgerTransaction.findUnique({
            where: { idempotencyKey: input.idempotencyKey },
            include: { entries: true },
        });
        if (existing) {
            return existing;
        }
        const ledgerTransaction = await transaction.ledgerTransaction.create({
            data: {
                idempotencyKey: input.idempotencyKey,
                referenceType: input.referenceType,
                referenceId: input.referenceId,
                actorId: input.actorId,
            },
        });
        const entries = [];
        for (const line of input.entries) {
            const account = await transaction.ledgerAccount.upsert({
                where: { code: line.accountCode },
                update: {},
                create: {
                    code: line.accountCode,
                    type: line.accountType,
                    userId: line.userId,
                },
            });
            entries.push(await transaction.ledgerPosting.create({
                data: {
                    transactionId: ledgerTransaction.id,
                    accountId: account.id,
                    debit: line.debit,
                    credit: line.credit,
                },
            }));
        }
        return { ...ledgerTransaction, entries };
    }
    async getBalance(accountCode) {
        const account = await this.prisma.ledgerAccount.findUnique({
            where: { code: accountCode },
            select: { id: true },
        });
        if (!account) {
            return { accountCode, debits: 0, credits: 0, net: 0 };
        }
        const balance = await this.prisma.ledgerPosting.aggregate({
            where: { accountId: account.id },
            _sum: { debit: true, credit: true },
        });
        const debits = balance._sum.debit ?? 0;
        const credits = balance._sum.credit ?? 0;
        return { accountCode, debits, credits, net: debits - credits };
    }
    validate(input) {
        if (!input.idempotencyKey.trim() || input.entries.length < 2) {
            throw new common_1.BadRequestException('Ledger postings need an idempotency key and at least two lines');
        }
        let debits = 0;
        let credits = 0;
        for (const entry of input.entries) {
            if (!entry.accountCode.trim() ||
                !entry.accountType.trim() ||
                !Number.isSafeInteger(entry.debit) ||
                !Number.isSafeInteger(entry.credit) ||
                entry.debit < 0 ||
                entry.credit < 0 ||
                (entry.debit === 0) === (entry.credit === 0)) {
                throw new common_1.BadRequestException('Invalid ledger line');
            }
            debits += entry.debit;
            credits += entry.credit;
        }
        if (!Number.isSafeInteger(debits) ||
            !Number.isSafeInteger(credits) ||
            debits === 0 ||
            debits !== credits) {
            throw new common_1.BadRequestException('Ledger transaction must balance');
        }
    }
};
exports.LedgerPostingService = LedgerPostingService;
exports.LedgerPostingService = LedgerPostingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], LedgerPostingService);
//# sourceMappingURL=ledger-posting.service.js.map