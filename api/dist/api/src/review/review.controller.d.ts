import ReviewService from './review.service';
import { CreateReviewDto } from './dto/create-review.dto';
export default class ReviewController {
    private reviewService;
    constructor(reviewService: ReviewService);
    create(body: CreateReviewDto): Promise<{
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
    }>;
    getByTutor(tutorId: string): Promise<({
        booking: {
            learner: {
                id: string;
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
        };
    } & {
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
    })[]>;
    getByBooking(bookingId: string): Promise<{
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
    } | null>;
}
