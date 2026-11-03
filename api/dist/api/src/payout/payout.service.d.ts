import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
export declare class PayoutService {
    private readonly prisma;
    private readonly ledgerPosting;
    constructor(prisma: PrismaService, ledgerPosting: LedgerPostingService);
    reserve(userId: string, payoutAccountId: string, amount: number, idempotencyKey: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        amount: number;
        idempotencyKey: string;
        payoutAccountId: string;
    }>;
}
