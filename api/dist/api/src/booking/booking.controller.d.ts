import BookingService from './booking.service';
import CreateBookingDto from './dto/create-booking.dto';
export default class BookingController {
    private bookingService;
    constructor(bookingService: BookingService);
    create(dto: CreateBookingDto, req: any): Promise<{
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
    }>;
    confirm(bookingId: string, req: any): Promise<{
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
    } | null>;
    complete(bookingId: string, req: any): Promise<{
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
    }>;
    cancel(bookingId: string, body: {
        hoursBeforeStart: number;
    }, req: any): Promise<{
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
    }>;
    findOne(bookingId: string): Promise<({
        ad: {
            user: {
                name: string | null;
                username: string;
            };
        } & {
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
    }) | null>;
    getLearnerBookings(userId: string): Promise<({
        ad: {
            user: {
                university: string | null;
                name: string | null;
                username: string;
            };
        } & {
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
        review: {
            id: string;
            status: string;
            deletedAt: Date | null;
            moderationReason: string | null;
            createdAt: Date;
            tutorId: string;
            adId: string | null;
            bookingId: string;
            rating: number;
            comment: string | null;
        } | null;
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
    })[] | ({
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
        review: {
            id: string;
            status: string;
            deletedAt: Date | null;
            moderationReason: string | null;
            createdAt: Date;
            tutorId: string;
            adId: string | null;
            bookingId: string;
            rating: number;
            comment: string | null;
        } | null;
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
    getTutorBookings(userId: string): Promise<({
        ad: {
            user: {
                university: string | null;
                name: string | null;
                username: string;
            };
        } & {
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
        review: {
            id: string;
            status: string;
            deletedAt: Date | null;
            moderationReason: string | null;
            createdAt: Date;
            tutorId: string;
            adId: string | null;
            bookingId: string;
            rating: number;
            comment: string | null;
        } | null;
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
    })[] | ({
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
        review: {
            id: string;
            status: string;
            deletedAt: Date | null;
            moderationReason: string | null;
            createdAt: Date;
            tutorId: string;
            adId: string | null;
            bookingId: string;
            rating: number;
            comment: string | null;
        } | null;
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
}
