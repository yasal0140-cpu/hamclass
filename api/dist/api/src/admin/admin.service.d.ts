import { PrismaService } from '../prisma/prisma.service';
export default class AdminService {
    private prisma;
    constructor(prisma: PrismaService);
    suspendUser(userId: string, actorId: string, actorRoles: string[], reason?: string): Promise<{
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    }>;
    activateUser(userId: string, actorId: string, actorRoles: string[]): Promise<{
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    }>;
    setCommissionRate(rate: number, actorRoles: string[]): Promise<{
        key: string;
        value: string;
    }>;
    getAllUsers(actorRoles: string[]): Promise<{
        id: string;
        role: string;
        email: string;
        username: string;
        name: string | null;
        emailVerified: boolean;
        status: string;
        createdAt: Date;
    }[]>;
    disableAd(adId: string, actorId: string, actorRoles: string[]): Promise<{
        id: string;
        university: string | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string;
        userId: string;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
    }>;
    getReports(actorRoles: string[]): Promise<({
        reporter: {
            id: string;
            username: string;
            name: string | null;
        };
    } & {
        id: string;
        status: string;
        createdAt: Date;
        reporterId: string;
        targetType: string;
        targetId: string;
        reason: string;
    })[]>;
    getAllBookings(actorRoles: string[]): Promise<({
        ad: {
            id: string;
            university: string | null;
            status: string;
            deletedAt: Date | null;
            moderationReason: string | null;
            createdAt: Date;
            updatedAt: Date;
            universityId: string;
            userId: string;
            courseTitle: string;
            pricePerHour: number;
            deliveryMode: string;
        };
        learner: {
            id: string;
            username: string;
            name: string | null;
        };
        tutor: {
            id: string;
            username: string;
            name: string | null;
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
    })[]>;
    getAllPayments(actorRoles: string[]): Promise<({
        booking: ({
            learner: {
                id: string;
                username: string;
                name: string | null;
            };
            tutor: {
                id: string;
                username: string;
                name: string | null;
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
    })[]>;
    getPilotMetrics(actorRoles: string[], now?: Date): Promise<{
        status: string;
        period: {
            start: string;
            end: string;
            timezone: string;
        };
        metrics: {
            activeTutoringAds: {
                value: number;
                definition: string;
            };
            paidClassesRated: {
                numerator: number;
                denominator: number;
                rate: number | null;
                definition: string;
            };
            successfulTransactions: {
                value: number;
                definition: string;
            };
            adViewToRequestConversion: {
                value: null;
                status: string;
            };
            adPostingTime: {
                value: null;
                status: string;
            };
        };
        limitations: string[];
    }>;
}
