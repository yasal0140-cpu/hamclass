import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';
export type FakePaymentScenario = 'success' | 'cancel' | 'failure' | 'delayed' | 'duplicate' | 'refund' | 'payout';
type PaymentCallbackInput = {
    provider: string;
    providerRef: string;
    eventType: string;
    idempotencyKey: string;
    payloadHash: string;
};
export default class PaymentService {
    private prisma;
    private ledgerPosting;
    constructor(prisma: PrismaService, ledgerPosting: LedgerPostingService);
    createPayment(data: {
        bookingId?: string;
        resourceOrderId?: string;
        type: 'class' | 'resource';
        amount: number;
        commission: number;
        tutorShare: number;
        provider: string;
        actorId?: string;
        idempotencyKey?: string;
    }): Promise<{
        booking: {
            id: string;
            status: string;
            createdAt: Date;
            updatedAt: Date;
            commission: number;
            learnerId: string;
            tutorId: string;
            adId: string;
            startTime: Date;
            endTime: Date;
            priceTotal: number;
            tutorShare: number;
            refundAmount: number | null;
            tutorRelease: number | null;
            commissionPolicySnapshot: Prisma.JsonValue;
            learnerSnapshot: Prisma.JsonValue;
            tutorSnapshot: Prisma.JsonValue;
            adSnapshot: Prisma.JsonValue;
            priceSnapshot: Prisma.JsonValue;
        } | null;
    } & {
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    }>;
    findById(paymentId: string): Promise<{
        booking: ({
            ad: {
                id: string;
                university: string | null;
                courseTitle: string;
                pricePerHour: number;
                deliveryMode: string;
                status: string;
                deletedAt: Date | null;
                moderationReason: string | null;
                createdAt: Date;
                updatedAt: Date;
                userId: string;
                universityId: string;
            };
            learner: {
                id: string;
                name: string | null;
                username: string;
            };
            tutor: {
                id: string;
                name: string | null;
                username: string;
            };
        } & {
            id: string;
            status: string;
            createdAt: Date;
            updatedAt: Date;
            commission: number;
            learnerId: string;
            tutorId: string;
            adId: string;
            startTime: Date;
            endTime: Date;
            priceTotal: number;
            tutorShare: number;
            refundAmount: number | null;
            tutorRelease: number | null;
            commissionPolicySnapshot: Prisma.JsonValue;
            learnerSnapshot: Prisma.JsonValue;
            tutorSnapshot: Prisma.JsonValue;
            adSnapshot: Prisma.JsonValue;
            priceSnapshot: Prisma.JsonValue;
        }) | null;
    } & {
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    }>;
    findByBooking(bookingId: string): Promise<({
        booking: ({
            ad: {
                id: string;
                university: string | null;
                courseTitle: string;
                pricePerHour: number;
                deliveryMode: string;
                status: string;
                deletedAt: Date | null;
                moderationReason: string | null;
                createdAt: Date;
                updatedAt: Date;
                userId: string;
                universityId: string;
            };
            learner: {
                id: string;
                name: string | null;
                username: string;
            };
            tutor: {
                id: string;
                name: string | null;
                username: string;
            };
        } & {
            id: string;
            status: string;
            createdAt: Date;
            updatedAt: Date;
            commission: number;
            learnerId: string;
            tutorId: string;
            adId: string;
            startTime: Date;
            endTime: Date;
            priceTotal: number;
            tutorShare: number;
            refundAmount: number | null;
            tutorRelease: number | null;
            commissionPolicySnapshot: Prisma.JsonValue;
            learnerSnapshot: Prisma.JsonValue;
            tutorSnapshot: Prisma.JsonValue;
            adSnapshot: Prisma.JsonValue;
            priceSnapshot: Prisma.JsonValue;
        }) | null;
    } & {
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    }) | null>;
    confirmPayment(paymentId: string, providerRef: string, gatewayFee?: number, callback?: PaymentCallbackInput): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    } | null>;
    releasePayment(paymentId: string, actorId?: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    } | null>;
    refundPayment(paymentId: string, refundAmount: number, actorId?: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    } | null>;
    simulatePayment(paymentId: string, scenario: FakePaymentScenario): Promise<{
        status: string;
    } | null>;
    private failFakePayment;
    handleWebhook(provider: string, providerRef: string, status: string, gatewayFee?: number, callbackIdempotencyKey?: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        commission: number;
        tutorShare: number;
        bookingId: string | null;
        type: string;
        amount: number;
        gatewayFee: number | null;
        provider: string;
        providerRef: string | null;
        payloadHash: string | null;
        idempotencyKey: string | null;
        createdById: string | null;
    } | null>;
    private withLockedPayment;
    private markCallbackProcessed;
    private transitionBooking;
}
export {};
