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
const ad_service_1 = __importDefault(require("./ad.service"));
const create_ad_dto_1 = require("./dto/create-ad.dto");
const auth_guard_1 = require("../auth/auth.guard");
const verified_user_guard_1 = require("../auth/verified-user.guard");
let AdController = class AdController {
    constructor(adService) {
        this.adService = adService;
    }
    async create(dto, req) {
        return this.adService.create({
            userId: req.user.id,
            universityId: dto.universityId,
            courseTitle: dto.courseTitle,
            pricePerHour: dto.pricePerHour,
            deliveryMode: dto.deliveryMode,
        });
    }
    async findAll(university, courseTitle) {
        return this.adService.findAll(university, courseTitle);
    }
    async findMyAds(req) {
        return this.adService.findByUser(req.user.id);
    }
    async findOne(adId) {
        return this.adService.findById(adId);
    }
    async update(adId, data, req) {
        return this.adService.update(adId, data, req.user.id);
    }
    async remove(adId, req) {
        return this.adService.delete(adId, req.user.id);
    }
};
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_ad_dto_1.CreateAdDto, Object]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('university')),
    __param(1, (0, common_1.Query)('courseTitle')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('my'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "findMyAds", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, verified_user_guard_1.VerifiedUserGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdController.prototype, "remove", null);
AdController = __decorate([
    (0, common_1.Controller)('ads'),
    __metadata("design:paramtypes", [ad_service_1.default])
], AdController);
exports.default = AdController;
//# sourceMappingURL=ad.controller.js.map