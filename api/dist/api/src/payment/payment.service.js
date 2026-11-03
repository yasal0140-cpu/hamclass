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
const crypto_1 = require("crypto");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const ledger_posting_service_1 = require("../ledger/ledger-posting.service");
const payment_attempt_machine_1 = require("./payment-attempt.machine");
const booking_machine_1 = require("../booking/booking.machine");
let PaymentService = class PaymentService {
    constructor(prisma, ledgerPosting) {
        this.prisma = prisma;
        this.ledgerPosting = ledgerPosting;
    }
    async createPayment(data) {
        if (!Number.isSafeInteger(data.amount) ||
            data.amount <= 0 ||
            !Number.isSafeInteger(data.commission) ||
            data.commission < 0 ||
            !Number.isSafeInteger(data.tutorShare) ||
            data.tutorShare < 0 ||
            data.amount !== data.commission + data.tutorShare) {
            throw new common_1.BadRequestException('Invalid payment amount split');
        }
        return this.prisma.$transaction(async (transaction) => {
            if (data.idempotencyKey) {
                const existing = await transaction.payment.findUnique({
                    where: { idempotencyKey: data.idempotencyKey },
                    include: { booking: true },
                });
                if (existing) {
                    if (existing.bookingId !== data.bookingId ||
                        existing.type !== data.type ||
                        existing.amount !== data.amount ||
                        existing.commission !== data.commission ||
                        existing.tutorShare !== data.tutorShare ||
                        existing.provider !== data.provider ||
                        existing.createdById !== data.actorId) {
                        throw new common_1.BadRequestException('Payment idempotency key was reused with different details');
                    }
                    return existing;
                }
            }
            if (data.bookingId) {
                await transaction.$queryRaw `
            SELECT "id" FROM "Booking" WHERE "id" = ${data.bookingId}::uuid FOR UPDATE
          `;
                const booking = await transaction.booking.findUnique({
                    where: { id: data.bookingId },
                });
                if (!booking)
                    throw new common_1.NotFoundException('Booking not found');
                if (data.actorId && data.actorId !== booking.learnerId) {
                    throw new common_1.BadRequestException('Only the learner can start payment');
                }
                const transition = this.transitionBooking((0, booking_machine_1.bookingStateFromStatus)(booking.status), 'payment_pending', data.actorId ? 'learner' : 'system');
                if (!transition.idempotent) {
                    const changed = await transaction.booking.updateMany({
                        where: { id: booking.id, status: booking.status },
                        data: { status: (0, booking_machine_1.bookingStatusFromState)(transition.state) },
                    });
                    if (changed.count !== 1) {
                        throw new common_1.BadRequestException('Booking state changed during payment');
                    }
                }
            }
            const initialTransition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('new', 'start', data.actorId ? 'buyer' : 'system');
            return transaction.payment.create({
                data: {
                    bookingId: data.bookingId,
                    type: data.type,
                    amount: data.amount,
                    commission: data.commission,
                    tutorShare: data.tutorShare,
                    status: initialTransition.state,
                    provider: data.provider,
                    createdById: data.actorId,
                    idempotencyKey: data.idempotencyKey,
                },
                include: {
                    booking: {
                        include: {
                            learner: { select: { id: true, name: true, email: true } },
                            tutor: { select: { id: true, name: true, email: true } },
                            ad: true,
                        },
                    },
                },
            });
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
    }
    async findById(paymentId) {
        const payment = await this.prisma.payment.findUnique({
            where: { id: paymentId },
            include: {
                booking: {
                    include: {
                        learner: { select: { id: true, name: true, username: true } },
                        tutor: { select: { id: true, name: true, username: true } },
                        ad: true,
                    },
                },
            },
        });
        if (!payment) {
            throw new common_1.NotFoundException('Payment not found');
        }
        if (!payment.booking) {
            throw new common_1.BadRequestException('Payment is not associated with a class booking');
        }
        return payment;
    }
    async findByBooking(bookingId) {
        return this.prisma.payment.findUnique({
            where: { bookingId },
            include: {
                booking: {
                    include: {
                        learner: { select: { id: true, name: true, username: true } },
                        tutor: { select: { id: true, name: true, username: true } },
                        ad: true,
                    },
                },
            },
        });
    }
    async confirmPayment(paymentId, providerRef, gatewayFee, callback) {
        return this.withLockedPayment(paymentId, async (transaction) => {
            const payment = await transaction.payment.findUnique({
                where: { id: paymentId },
                include: { booking: true },
            });
            if (!payment) {
                throw new common_1.NotFoundException('Payment not found');
            }
            if (!payment.booking) {
                throw new common_1.BadRequestException('Payment is not associated with a class booking');
            }
            if (callback) {
                const existingCallback = await transaction.paymentCallback.findUnique({
                    where: { idempotencyKey: callback.idempotencyKey },
                });
                if (existingCallback &&
                    existingCallback.payloadHash !== callback.payloadHash) {
                    throw new common_1.BadRequestException('Callback idempotency key was reused with a different payload');
                }
                if (existingCallback?.status === 'processed') {
                    return payment;
                }
                if (!existingCallback) {
                    await transaction.paymentCallback.create({
                        data: {
                            paymentId: payment.id,
                            provider: callback.provider,
                            providerRef: callback.providerRef,
                            eventType: callback.eventType,
                            idempotencyKey: callback.idempotencyKey,
                            payloadHash: callback.payloadHash,
                            status: 'processing',
                        },
                    });
                }
            }
            if (['held', 'released'].includes(payment.status) &&
                payment.providerRef === providerRef) {
                await this.markCallbackProcessed(transaction, callback);
                return payment;
            }
            if (payment.status !== 'pending') {
                throw new common_1.BadRequestException('Payment already processed');
            }
            const transition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('pending', 'pay', callback ? 'provider' : 'system');
            await transaction.$queryRaw `
        SELECT "id" FROM "Booking" WHERE "id" = ${payment.booking.id}::uuid FOR UPDATE
      `;
            let bookingState = (0, booking_machine_1.bookingStateFromStatus)(payment.booking.status);
            if (bookingState === 'ACCEPTED') {
                const pendingTransition = this.transitionBooking(bookingState, 'payment_pending', 'system');
                const pendingChanged = await transaction.booking.updateMany({
                    where: {
                        id: payment.booking.id,
                        status: payment.booking.status,
                    },
                    data: { status: (0, booking_machine_1.bookingStatusFromState)(pendingTransition.state) },
                });
                if (pendingChanged.count !== 1) {
                    throw new common_1.BadRequestException('Booking state changed during payment');
                }
                bookingState = pendingTransition.state;
            }
            const bookingTransition = this.transitionBooking(bookingState, 'pay', callback ? 'provider' : 'system');
            const bookingChanged = await transaction.booking.updateMany({
                where: {
                    id: payment.booking.id,
                    status: (0, booking_machine_1.bookingStatusFromState)(bookingState),
                },
                data: { status: (0, booking_machine_1.bookingStatusFromState)(bookingTransition.state) },
            });
            if (bookingChanged.count !== 1) {
                throw new common_1.BadRequestException('Booking state changed during payment');
            }
            const changed = await transaction.payment.updateMany({
                where: { id: paymentId, status: 'pending' },
                data: {
                    status: transition.state,
                    providerRef,
                    gatewayFee,
                    payloadHash: callback?.payloadHash,
                    updatedAt: new Date(),
                },
            });
            if (changed.count !== 1) {
                throw new common_1.BadRequestException('Payment is no longer pending');
            }
            await this.ledgerPosting.postInTransaction(transaction, {
                idempotencyKey: `payment-confirm:${payment.id}`,
                referenceType: 'payment-confirm',
                referenceId: payment.id,
                entries: [
                    {
                        accountCode: 'provider_clearing',
                        accountType: 'asset',
                        debit: payment.amount,
                        credit: 0,
                    },
                    {
                        accountCode: `tutor_pending:${payment.booking.tutorId}`,
                        accountType: 'liability',
                        userId: payment.booking.tutorId,
                        debit: 0,
                        credit: payment.tutorShare,
                    },
                    {
                        accountCode: 'platform_commission',
                        accountType: 'revenue',
                        debit: 0,
                        credit: payment.commission,
                    },
                ].filter((entry) => entry.debit > 0 || entry.credit > 0),
            });
            if (gatewayFee && gatewayFee > 0) {
                await this.ledgerPosting.postInTransaction(transaction, {
                    idempotencyKey: `provider-fee:${payment.id}`,
                    referenceType: 'provider-fee',
                    referenceId: payment.id,
                    entries: [
                        {
                            accountCode: 'provider_costs',
                            accountType: 'expense',
                            debit: gatewayFee,
                            credit: 0,
                        },
                        {
                            accountCode: 'provider_clearing',
                            accountType: 'asset',
                            debit: 0,
                            credit: gatewayFee,
                        },
                    ],
                });
            }
            await this.markCallbackProcessed(transaction, callback);
            return transaction.payment.findUnique({ where: { id: paymentId } });
        });
    }
    async releasePayment(paymentId, actorId) {
        return this.withLockedPayment(paymentId, async (transaction) => {
            const payment = await transaction.payment.findUnique({
                where: { id: paymentId },
                include: { booking: true },
            });
            if (!payment) {
                throw new common_1.NotFoundException('Payment not found');
            }
            if (!payment.booking) {
                throw new common_1.BadRequestException('Payment is not associated with a class booking');
            }
            const actor = actorId === undefined
                ? 'system'
                : actorId === payment.booking.tutorId
                    ? 'tutor'
                    : 'system';
            if (actorId !== undefined && actor === 'system') {
                throw new common_1.BadRequestException('Only the tutor can release this payment');
            }
            if (payment.status === 'released') {
                (0, payment_attempt_machine_1.transitionPaymentAttempt)('released', 'release', actor);
                return payment;
            }
            if (payment.status !== 'held') {
                throw new common_1.BadRequestException('Payment is not in held status');
            }
            const transition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('held', 'release', actor);
            const changed = await transaction.payment.updateMany({
                where: { id: paymentId, status: 'held' },
                data: { status: transition.state, updatedAt: new Date() },
            });
            if (changed.count !== 1) {
                throw new common_1.BadRequestException('Payment is no longer held');
            }
            await this.ledgerPosting.postInTransaction(transaction, {
                idempotencyKey: `payment-release:${payment.id}`,
                referenceType: 'payment-release',
                referenceId: payment.id,
                entries: [
                    {
                        accountCode: `tutor_pending:${payment.booking.tutorId}`,
                        accountType: 'liability',
                        userId: payment.booking.tutorId,
                        debit: payment.tutorShare,
                        credit: 0,
                    },
                    {
                        accountCode: `tutor_withdrawable:${payment.booking.tutorId}`,
                        accountType: 'liability',
                        userId: payment.booking.tutorId,
                        debit: 0,
                        credit: payment.tutorShare,
                    },
                ],
            });
            return transaction.payment.findUnique({ where: { id: paymentId } });
        });
    }
    async refundPayment(paymentId, refundAmount, actorId) {
        return this.withLockedPayment(paymentId, async (transaction) => {
            const payment = await transaction.payment.findUnique({
                where: { id: paymentId },
                include: { booking: true },
            });
            if (!payment) {
                throw new common_1.NotFoundException('Payment not found');
            }
            if (!payment.booking) {
                throw new common_1.BadRequestException('Payment is not associated with a class booking');
            }
            const actor = actorId === undefined
                ? 'system'
                : actorId === payment.booking.learnerId
                    ? 'buyer'
                    : 'system';
            if (actorId !== undefined && actor === 'system') {
                throw new common_1.BadRequestException('Only the learner can refund this payment');
            }
            if (payment.status === 'refunded') {
                (0, payment_attempt_machine_1.transitionPaymentAttempt)('refunded', 'refund', actor);
                return payment;
            }
            if (payment.status !== 'held') {
                throw new common_1.BadRequestException('Only held payments can be refunded');
            }
            if (!Number.isSafeInteger(refundAmount) ||
                refundAmount <= 0 ||
                refundAmount > payment.amount) {
                throw new common_1.BadRequestException('Refund amount is outside the payment amount');
            }
            const transition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('held', 'refund', actor);
            const changed = await transaction.payment.updateMany({
                where: { id: paymentId, status: 'held' },
                data: { status: transition.state, updatedAt: new Date() },
            });
            if (changed.count !== 1) {
                throw new common_1.BadRequestException('Payment is no longer held');
            }
            const tutorRefund = Math.floor((refundAmount * payment.tutorShare) / payment.amount);
            const commissionRefund = refundAmount - tutorRefund;
            const refundEntries = [];
            if (tutorRefund > 0) {
                refundEntries.push({
                    accountCode: `tutor_pending:${payment.booking.tutorId}`,
                    accountType: 'liability',
                    userId: payment.booking.tutorId,
                    debit: tutorRefund,
                    credit: 0,
                });
            }
            if (commissionRefund > 0) {
                refundEntries.push({
                    accountCode: 'platform_commission',
                    accountType: 'revenue',
                    debit: commissionRefund,
                    credit: 0,
                });
            }
            refundEntries.push({
                accountCode: 'provider_clearing',
                accountType: 'asset',
                debit: 0,
                credit: refundAmount,
            });
            await this.ledgerPosting.postInTransaction(transaction, {
                idempotencyKey: `payment-refund:${payment.id}`,
                referenceType: 'payment-refund',
                referenceId: payment.id,
                entries: refundEntries,
            });
            const bookingTransition = this.transitionBooking((0, booking_machine_1.bookingStateFromStatus)(payment.booking.status), 'cancel', 'system');
            const bookingChanged = await transaction.booking.updateMany({
                where: {
                    id: payment.booking.id,
                    status: payment.booking.status,
                },
                data: { status: (0, booking_machine_1.bookingStatusFromState)(bookingTransition.state) },
            });
            if (bookingChanged.count !== 1) {
                throw new common_1.BadRequestException('Booking state changed during refund');
            }
            return transaction.payment.findUnique({ where: { id: paymentId } });
        });
    }
    async simulatePayment(paymentId, scenario) {
        const payment = await this.prisma.payment.findUnique({
            where: { id: paymentId },
        });
        if (!payment) {
            throw new common_1.NotFoundException('Payment not found');
        }
        if (payment.provider !== 'fake') {
            throw new common_1.BadRequestException('Only fake payments can be simulated');
        }
        const providerRef = payment.providerRef ?? `fake_${payment.id}`;
        switch (scenario) {
            case 'success':
                return this.confirmPayment(paymentId, providerRef);
            case 'duplicate':
                await this.confirmPayment(paymentId, providerRef);
                return this.confirmPayment(paymentId, providerRef);
            case 'delayed':
                if (payment.status !== 'pending') {
                    throw new common_1.BadRequestException('Only pending payments can be delayed');
                }
                return this.prisma.payment.update({
                    where: { id: paymentId },
                    data: { providerRef },
                });
            case 'cancel':
                return this.failFakePayment(paymentId, payment, 'cancelled');
            case 'failure':
                return this.failFakePayment(paymentId, payment, 'failed');
            case 'refund':
                if (payment.status === 'pending') {
                    await this.confirmPayment(paymentId, providerRef);
                }
                return this.refundPayment(paymentId, payment.amount);
            case 'payout':
                if (payment.status === 'pending') {
                    await this.confirmPayment(paymentId, providerRef);
                }
                return this.releasePayment(paymentId);
            default:
                throw new common_1.BadRequestException('Unknown fake payment scenario');
        }
    }
    async failFakePayment(paymentId, payment, status) {
        if (payment.status === status) {
            (0, payment_attempt_machine_1.transitionPaymentAttempt)(status, status === 'cancelled' ? 'cancel' : 'fail', 'system');
            return payment;
        }
        if (payment.status !== 'pending') {
            throw new common_1.BadRequestException('Only pending payments can fail or cancel');
        }
        const transition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('pending', status === 'cancelled' ? 'cancel' : 'fail', 'system');
        return this.prisma.payment.update({
            where: { id: paymentId },
            data: { status: transition.state },
        });
    }
    async handleWebhook(provider, providerRef, status, gatewayFee, callbackIdempotencyKey) {
        const payment = await this.prisma.payment.findFirst({
            where: { provider, providerRef },
            include: { booking: true },
        });
        if (!payment) {
            throw new common_1.NotFoundException('Payment not found for this provider reference');
        }
        const payloadHash = (0, crypto_1.createHash)('sha256')
            .update(JSON.stringify({ provider, providerRef, status, gatewayFee }))
            .digest('hex');
        const callback = {
            provider,
            providerRef,
            eventType: status,
            idempotencyKey: callbackIdempotencyKey ??
                `callback:${provider}:${providerRef}:${status.toLowerCase()}`,
            payloadHash,
        };
        if (status === 'success' || status === 'completed' || status === 'paid') {
            return this.confirmPayment(payment.id, providerRef, gatewayFee, callback);
        }
        else if (status === 'failed' || status === 'cancelled') {
            return this.withLockedPayment(payment.id, async (transaction) => {
                const current = await transaction.payment.findUnique({
                    where: { id: payment.id },
                });
                if (!current) {
                    throw new common_1.NotFoundException('Payment not found');
                }
                const existingCallback = await transaction.paymentCallback.findUnique({
                    where: { idempotencyKey: callback.idempotencyKey },
                });
                if (existingCallback &&
                    existingCallback.payloadHash !== callback.payloadHash) {
                    throw new common_1.BadRequestException('Callback idempotency key was reused with a different payload');
                }
                if (existingCallback?.status === 'processed') {
                    return current;
                }
                if (!existingCallback) {
                    await transaction.paymentCallback.create({
                        data: {
                            paymentId: payment.id,
                            provider,
                            providerRef,
                            eventType: status,
                            idempotencyKey: callback.idempotencyKey,
                            payloadHash,
                            status: 'processing',
                        },
                    });
                }
                if (current.status !== status && current.status !== 'pending') {
                    throw new common_1.BadRequestException('Payment already processed');
                }
                if (current.status === 'pending') {
                    const transition = (0, payment_attempt_machine_1.transitionPaymentAttempt)('pending', status === 'cancelled' ? 'cancel' : 'fail', 'provider');
                    await transaction.payment.updateMany({
                        where: { id: payment.id, status: 'pending' },
                        data: {
                            status: transition.state,
                            payloadHash,
                            updatedAt: new Date(),
                        },
                    });
                }
                await this.markCallbackProcessed(transaction, callback);
                return transaction.payment.findUnique({ where: { id: payment.id } });
            });
        }
        throw new common_1.BadRequestException(`Unknown payment status: ${status}`);
    }
    withLockedPayment(paymentId, operation) {
        return this.prisma.$transaction(async (transaction) => {
            await transaction.$queryRaw `
          SELECT "id" FROM "Payment" WHERE "id" = ${paymentId}::uuid FOR UPDATE
        `;
            return operation(transaction);
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
    }
    async markCallbackProcessed(transaction, callback) {
        if (callback) {
            await transaction.paymentCallback.update({
                where: { idempotencyKey: callback.idempotencyKey },
                data: { status: 'processed', processedAt: new Date() },
            });
        }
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
PaymentService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ledger_posting_service_1.LedgerPostingService])
], PaymentService);
exports.default = PaymentService;
//# sourceMappingURL=payment.service.js.map