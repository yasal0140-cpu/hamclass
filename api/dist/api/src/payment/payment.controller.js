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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const payment_service_1 = __importDefault(require("./payment.service"));
const auth_guard_1 = require("../auth/auth.guard");
const verified_user_guard_1 = require("../auth/verified-user.guard");
let PaymentController = class PaymentController {
    constructor(paymentService) {
        this.paymentService = paymentService;
    }
    async create(body, req) {
        return this.paymentService.createPayment({
            bookingId: body.bookingId,
            resourceOrderId: body.resourceOrderId,
            type: body.type,
            amount: body.amount,
            commission: body.commission,
            tutorShare: body.tutorShare,
            provider: 'fake',
            actorId: req.user.id,
            idempotencyKey: body.idempotencyKey,
        });
    }
    async findOne(paymentId) {
        return this.paymentService.findById(paymentId);
    }
    async findByBooking(bookingId) {
        return this.paymentService.findByBooking(bookingId);
    }
    async confirm(paymentId, body) {
        return this.paymentService.confirmPayment(paymentId, body.providerRef, body.gatewayFee);
    }
    async simulate(paymentId, body) {
        return this.paymentService.simulatePayment(paymentId, body.scenario);
    }
    async release(paymentId, req) {
        return this.paymentService.releasePayment(paymentId, req.user.id);
    }
    async refund(paymentId, body, req) {
        return this.paymentService.refundPayment(paymentId, body.refundAmount, req.user.id);
    }
    async webhook(body) {
        return this.paymentService.handleWebhook(body.provider, body.providerRef, body.status, body.gatewayFee, body.idempotencyKey);
    }
};
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "findOne", null);
__decorate([
    (0, common_1.Get)('booking/:bookingId'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('bookingId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "findByBooking", null);
__decorate([
    (0, common_1.Post)(':id/confirm'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "confirm", null);
__decorate([
    (0, common_1.Post)(':id/simulate'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "simulate", null);
__decorate([
    (0, common_1.Post)(':id/release'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "release", null);
__decorate([
    (0, common_1.Post)(':id/refund'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "refund", null);
__decorate([
    (0, common_1.Post)('webhook'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PaymentController.prototype, "webhook", null);
PaymentController = __decorate([
    (0, common_1.Controller)('payments'),
    __metadata("design:paramtypes", [payment_service_1.default])
], PaymentController);
exports.default = PaymentController;
//# sourceMappingURL=payment.controller.js.map