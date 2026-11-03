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
const admin_service_1 = __importDefault(require("./admin.service"));
const auth_guard_1 = require("../auth/auth.guard");
const permission_guard_1 = require("../auth/permission.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
let AdminController = class AdminController {
    constructor(adminService) {
        this.adminService = adminService;
    }
    async suspendUser(userId, body = {}, request) {
        return this.adminService.suspendUser(userId, request.user.id, request.user.roles, body.reason);
    }
    async activateUser(userId, request) {
        return this.adminService.activateUser(userId, request.user.id, request.user.roles);
    }
    async getAllUsers(request) {
        return this.adminService.getAllUsers(request.user.roles);
    }
    async setCommission(body, request) {
        return this.adminService.setCommissionRate(body.rate, request.user.roles);
    }
    async disableAd(adId, request) {
        return this.adminService.disableAd(adId, request.user.id, request.user.roles);
    }
    async getReports(request) {
        return this.adminService.getReports(request.user.roles);
    }
    async getAllBookings(request) {
        return this.adminService.getAllBookings(request.user.roles);
    }
    async getAllPayments(request) {
        return this.adminService.getAllPayments(request.user.roles);
    }
    async getPilotMetrics(request) {
        return this.adminService.getPilotMetrics(request.user.roles);
    }
};
__decorate([
    (0, common_1.Post)('users/:id/suspend'),
    (0, permissions_decorator_1.RequirePermissions)('users:suspend'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "suspendUser", null);
__decorate([
    (0, common_1.Post)('users/:id/activate'),
    (0, permissions_decorator_1.RequirePermissions)('users:activate'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "activateUser", null);
__decorate([
    (0, common_1.Get)('users'),
    (0, permissions_decorator_1.RequirePermissions)('users:read'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAllUsers", null);
__decorate([
    (0, common_1.Post)('commission'),
    (0, permissions_decorator_1.RequirePermissions)('commission:manage'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setCommission", null);
__decorate([
    (0, common_1.Post)('ads/:id/disable'),
    (0, permissions_decorator_1.RequirePermissions)('ads:moderate'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "disableAd", null);
__decorate([
    (0, common_1.Get)('reports'),
    (0, permissions_decorator_1.RequirePermissions)('reports:read'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getReports", null);
__decorate([
    (0, common_1.Get)('bookings'),
    (0, permissions_decorator_1.RequirePermissions)('bookings:read'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAllBookings", null);
__decorate([
    (0, common_1.Get)('payments'),
    (0, permissions_decorator_1.RequirePermissions)('payments:read'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getAllPayments", null);
__decorate([
    (0, common_1.Get)('metrics/pilot'),
    (0, permissions_decorator_1.RequirePermissions)('metrics:read'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getPilotMetrics", null);
AdminController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, permission_guard_1.PermissionGuard),
    __metadata("design:paramtypes", [admin_service_1.default])
], AdminController);
exports.default = AdminController;
//# sourceMappingURL=admin.controller.js.map