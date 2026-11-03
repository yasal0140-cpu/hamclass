import PaymentService from './payment.service';
export default class PaymentController {
    private paymentService;
    constructor(paymentService: PaymentService);
    create(body: any, req: any): Promise<{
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
            commissionPolicySnapshot: import("@prisma/client/runtime/library").JsonValue;
            learnerSnapshot: import("@prisma/client/runtime/library").JsonValue;
            tutorSnapshot: import("@prisma/client/runtime/library").JsonValue;
            adSnapshot: import("@prisma/client/runtime/library").JsonValue;
            priceSnapshot: import("@prisma/client/runtime/library").JsonValue;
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
    findOne(paymentId: string): Promise<{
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
            commissionPolicySnapshot: import("@prisma/client/runtime/library").JsonValue;
            learnerSnapshot: import("@prisma/client/runtime/library").JsonValue;
            tutorSnapshot: import("@prisma/client/runtime/library").JsonValue;
            adSnapshot: import("@prisma/client/runtime/library").JsonValue;
            priceSnapshot: import("@prisma/client/runtime/library").JsonValue;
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
            commissionPolicySnapshot: import("@prisma/client/runtime/library").JsonValue;
            learnerSnapshot: import("@prisma/client/runtime/library").JsonValue;
            tutorSnapshot: import("@prisma/client/runtime/library").JsonValue;
            adSnapshot: import("@prisma/client/runtime/library").JsonValue;
            priceSnapshot: import("@prisma/client/runtime/library").JsonValue;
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
    confirm(paymentId: string, body: {
        providerRef: string;
        gatewayFee?: number;
    }): Promise<{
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
    simulate(paymentId: string, body: {
        scenario: 'success' | 'cancel' | 'failure' | 'delayed' | 'duplicate' | 'refund' | 'payout';
    }): Promise<{
        status: string;
    } | null>;
    release(paymentId: string, req: any): Promise<{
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
    refund(paymentId: string, body: {
        refundAmount: number;
    }, req: any): Promise<{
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
    webhook(body: {
        provider: string;
        providerRef: string;
        status: string;
        gatewayFee?: number;
        idempotencyKey?: string;
    }): Promise<{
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
}
