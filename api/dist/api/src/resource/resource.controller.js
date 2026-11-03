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
const resource_service_1 = __importDefault(require("./resource.service"));
const create_resource_dto_1 = __importDefault(require("./dto/create-resource.dto"));
const auth_guard_1 = require("../auth/auth.guard");
const verified_user_guard_1 = require("../auth/verified-user.guard");
let ResourceController = class ResourceController {
    constructor(resourceService) {
        this.resourceService = resourceService;
    }
    async create(dto, req) {
        return this.resourceService.createSeller({
            sellerId: req.user.id,
            title: dto.title,
            course: dto.course,
            type: dto.type,
            condition: dto.condition,
            price: dto.price,
            isDigital: dto.isDigital,
            description: dto.description,
        });
    }
    async createOrder(resourceId, body, req) {
        return this.resourceService.createOrder(req.user.id, resourceId, body.idempotencyKey);
    }
    async findAll() {
        return this.resourceService.findAll();
    }
    async findByCourse(course) {
        return this.resourceService.findByCourse(course);
    }
    async findOne(resourceId) {
        return this.resourceService.findById(resourceId);
    }
    async update(resourceId, data) {
        return this.resourceService.update(resourceId, data);
    }
    async remove(resourceId) {
        return this.resourceService.delete(resourceId);
    }
};
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_resource_dto_1.default, Object]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/orders'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "createOrder", null);
__decorate([
    (0, common_1.Get)(),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('course/:course'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Param)('course')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "findByCourse", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ResourceController.prototype, "remove", null);
ResourceController = __decorate([
    (0, common_1.Controller)('resources'),
    __metadata("design:paramtypes", [resource_service_1.default])
], ResourceController);
exports.default = ResourceController;
//# sourceMappingURL=resource.controller.js.map