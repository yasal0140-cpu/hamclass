import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export type LedgerLine = {
    accountCode: string;
    accountType: string;
    userId?: string;
    debit: number;
    credit: number;
};
export type LedgerPostingInput = {
    idempotencyKey: string;
    referenceType: string;
    referenceId?: string;
    actorId?: string;
    entries: LedgerLine[];
};
export declare class LedgerPostingService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    post(input: LedgerPostingInput): Promise<{
        entries: {
            id: string;
            createdAt: Date;
            debit: number;
            credit: number;
            transactionId: string;
            accountId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        idempotencyKey: string;
        referenceType: string;
        referenceId: string | null;
        actorId: string | null;
    }>;
    reverse(original: LedgerPostingInput, idempotencyKey: string, actorId?: string): Promise<{
        entries: {
            id: string;
            createdAt: Date;
            debit: number;
            credit: number;
            transactionId: string;
            accountId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        idempotencyKey: string;
        referenceType: string;
        referenceId: string | null;
        actorId: string | null;
    }>;
    postInTransaction(transaction: Prisma.TransactionClient, input: LedgerPostingInput): Promise<{
        entries: {
            id: string;
            createdAt: Date;
            debit: number;
            credit: number;
            transactionId: string;
            accountId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        idempotencyKey: string;
        referenceType: string;
        referenceId: string | null;
        actorId: string | null;
    }>;
    getBalance(accountCode: string): Promise<{
        accountCode: string;
        debits: number;
        credits: number;
        net: number;
    }>;
    private validate;
}
