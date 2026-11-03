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
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const shared_1 = require("shared");
let ReviewService = class ReviewService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(bookingId, tutorId, rating, comment) {
        if (comment && (0, shared_1.containsProhibitedPublicText)(comment)) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        const booking = await this.prisma.booking.findUnique({
            where: { id: bookingId },
        });
        if (!booking) {
            throw new common_1.BadRequestException('Booking not found');
        }
        if (booking.tutorId !== tutorId) {
            throw new common_1.BadRequestException('Not your booking');
        }
        if (booking.status !== 'completed') {
            throw new common_1.BadRequestException('Can only review completed bookings');
        }
        const existingReview = await this.prisma.review.findFirst({
            where: { bookingId },
        });
        if (existingReview) {
            throw new common_1.BadRequestException('Already reviewed this booking');
        }
        const review = await this.prisma.review.create({
            data: {
                bookingId,
                tutorId,
                rating,
                comment,
            },
        });
        return review;
    }
    async findByTutor(tutorId) {
        return this.prisma.review.findMany({
            where: { tutorId },
            include: {
                booking: {
                    include: {
                        learner: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async findByBooking(bookingId) {
        return this.prisma.review.findUnique({
            where: { bookingId },
        });
    }
};
ReviewService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ReviewService);
exports.default = ReviewService;
//# sourceMappingURL=review.service.js.map