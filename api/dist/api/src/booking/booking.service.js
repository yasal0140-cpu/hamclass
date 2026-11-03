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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const ad_service_1 = __importDefault(require("../ad/ad.service"));
const shared_1 = require("shared");
const booking_machine_1 = require("./booking.machine");
let BookingService = class BookingService {
    constructor(prisma, adService) {
        this.prisma = prisma;
        this.adService = adService;
    }
    async createBooking(learnerId, adId, startTime, endTime) {
        const ad = await this.adService.findById(adId);
        if (!ad || ad.status !== 'active') {
            throw new common_1.BadRequestException('Ad not found or inactive');
        }
        const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
        const priceTotal = ad.pricePerHour * Math.ceil(hours);
        const { commissionRials: commission, tutorShareRials: tutorShare } = (0, shared_1.calculateClassAmounts)(priceTotal);
        return this.prisma.$transaction(async (transaction) => {
            const existingBooking = await transaction.booking.findFirst({
                where: { adId, learnerId },
            });
            if (existingBooking) {
                throw new common_1.BadRequestException('You already have a booking for this ad');
            }
            const learner = await transaction.user.findUnique({
                where: { id: learnerId },
                select: { id: true, name: true, username: true },
            });
            if (!learner) {
                throw new common_1.BadRequestException('Learner not found');
            }
            return transaction.booking.create({
                data: {
                    learnerId,
                    tutorId: ad.userId,
                    adId,
                    status: 'pending',
                    startTime,
                    endTime,
                    priceTotal,
                    commission,
                    tutorShare,
                    commissionPolicySnapshot: {
                        version: 'mvp-12-percent-v1',
                        rateBps: 1200,
                        currency: 'IRR',
                    },
                    learnerSnapshot: learner,
                    tutorSnapshot: {
                        id: ad.user.id,
                        name: ad.user.name,
                        username: ad.user.username,
                    },
                    adSnapshot: {
                        id: ad.id,
                        courseTitle: ad.courseTitle,
                        universityId: ad.universityId,
                        deliveryMode: ad.deliveryMode,
                        pricePerHour: ad.pricePerHour,
                    },
                    priceSnapshot: {
                        currency: 'IRR',
                        amount: priceTotal,
                        commission,
                        tutorShare,
                    },
                },
            });
        }, { isolationLevel: 'Serializable' });
    }
    async confirmBooking(bookingId, actorId) {
        return this.prisma.$transaction(async (transaction) => {
            await transaction.$queryRaw `
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
            const booking = await transaction.booking.findUnique({
                where: { id: bookingId },
            });
            if (!booking) {
                throw new common_1.BadRequestException('Booking not found');
            }
            const transition = this.transitionBooking((0, booking_machine_1.bookingStateFromStatus)(booking.status), 'accept', this.bookingActor(booking, actorId));
            if (transition.idempotent)
                return booking;
            await transaction.$queryRaw `
          SELECT "id" FROM "User" WHERE "id" = ${booking.tutorId}::uuid FOR UPDATE
        `;
            const conflict = await transaction.booking.findFirst({
                where: {
                    id: { not: booking.id },
                    tutorId: booking.tutorId,
                    status: { in: ['confirmed', 'completed', 'disputed'] },
                    startTime: { lt: booking.endTime },
                    endTime: { gt: booking.startTime },
                },
            });
            if (conflict) {
                throw new common_1.BadRequestException('Tutor already has a booking during this time');
            }
            const changed = await transaction.booking.updateMany({
                where: { id: bookingId, status: 'pending' },
                data: { status: (0, booking_machine_1.bookingStatusFromState)(transition.state) },
            });
            if (changed.count !== 1) {
                throw new common_1.BadRequestException('Booking is no longer pending');
            }
            return transaction.booking.findUnique({ where: { id: bookingId } });
        }, { isolationLevel: 'Serializable' });
    }
    async completeBooking(bookingId, actorId) {
        return this.prisma.$transaction(async (transaction) => {
            await transaction.$queryRaw `
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
            const booking = await transaction.booking.findUnique({
                where: { id: bookingId },
            });
            if (!booking)
                throw new common_1.BadRequestException('Booking not found');
            const transition = this.transitionBooking((0, booking_machine_1.bookingStateFromStatus)(booking.status), 'complete', this.bookingActor(booking, actorId));
            if (transition.idempotent)
                return booking;
            return transaction.booking.update({
                where: { id: bookingId },
                data: { status: (0, booking_machine_1.bookingStatusFromState)(transition.state) },
            });
        });
    }
    async cancelBooking(bookingId, hoursBeforeStart, actorId) {
        return this.prisma.$transaction(async (transaction) => {
            await transaction.$queryRaw `
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
            const booking = await transaction.booking.findUnique({
                where: { id: bookingId },
                include: { ad: true },
            });
            if (!booking)
                throw new common_1.BadRequestException('Booking not found');
            const now = new Date();
            const hoursUntilStart = (booking.endTime.getTime() - now.getTime()) / (1000 * 60 * 60);
            const event = hoursUntilStart < 0 ? 'dispute' : 'cancel';
            const transition = this.transitionBooking((0, booking_machine_1.bookingStateFromStatus)(booking.status), event, this.bookingActor(booking, actorId));
            if (transition.idempotent)
                return booking;
            let refundAmount = booking.priceTotal;
            let tutorRelease = booking.commission;
            if (hoursUntilStart >= 0 && hoursUntilStart < 24) {
                refundAmount = Math.round(booking.priceTotal * 0.5);
                tutorRelease = Math.round(booking.commission * 0.5);
            }
            return transaction.booking.update({
                where: { id: bookingId },
                data: {
                    status: (0, booking_machine_1.bookingStatusFromState)(transition.state),
                    refundAmount,
                    tutorRelease,
                },
            });
        });
    }
    async getBooking(bookingId) {
        return this.prisma.booking.findUnique({
            where: { id: bookingId },
            include: {
                learner: { select: { id: true, name: true, username: true } },
                tutor: { select: { id: true, name: true, username: true } },
                ad: { include: { user: { select: { name: true, username: true } } } },
            },
        });
    }
    async getUserBookings(userId, role) {
        if (role === 'learner') {
            return this.prisma.booking.findMany({
                where: { learnerId: userId },
                include: {
                    ad: {
                        include: {
                            user: {
                                select: { name: true, username: true, university: true },
                            },
                        },
                    },
                    review: true,
                },
                orderBy: { createdAt: 'desc' },
            });
        }
        else {
            return this.prisma.booking.findMany({
                where: { tutorId: userId },
                include: {
                    learner: { select: { id: true, name: true, username: true } },
                    ad: true,
                    review: true,
                },
                orderBy: { createdAt: 'desc' },
            });
        }
    }
    bookingActor(booking, actorId) {
        if (!actorId)
            return 'system';
        if (actorId === booking.learnerId)
            return 'learner';
        if (actorId === booking.tutorId)
            return 'tutor';
        throw new common_1.BadRequestException('Actor is not a booking participant');
    }
    transitionBooking(state, event, actor) {
        try {
            return (0, booking_machine_1.transitionBooking)(state, event, actor);
        }
        catch (error) {
            if (error instanceof booking_machine_1.BookingTransitionError) {
                throw new common_1.BadRequestException(error.message);
            }
            throw error;
        }
    }
};
BookingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ad_service_1.default])
], BookingService);
exports.default = BookingService;
//# sourceMappingURL=booking.service.js.map