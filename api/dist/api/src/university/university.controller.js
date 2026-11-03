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
const university_service_1 = __importDefault(require("./university.service"));
const create_university_dto_1 = require("./dto/create-university.dto");
const auth_guard_1 = require("../auth/auth.guard");
const admin_guard_1 = require("../auth/admin.guard");
let UniversityController = class UniversityController {
    constructor(universityService) {
        this.universityService = universityService;
    }
    async listUniversities(search) {
        return this.universityService.listUniversities(search);
    }
    async listSuggestions() {
        return this.universityService.listSuggestions();
    }
    async getUniversity(id) {
        return this.universityService.getUniversity(id);
    }
    async createUniversity(dto, req) {
        return this.universityService.createUniversity(dto, req.user.id);
    }
    async suggestUniversity(dto, req) {
        return this.universityService.suggestUniversity(dto, req.user.id);
    }
    async approveSuggestion(id, req) {
        return this.universityService.approveSuggestion(id, req.user.id);
    }
    async rejectUniversity(id, body, req) {
        return this.universityService.rejectSuggestion(id, req.user.id, body.reason);
    }
};
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "listUniversities", null);
__decorate([
    (0, common_1.Get)('suggestions'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, admin_guard_1.AdminGuard),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "listSuggestions", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "getUniversity", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, admin_guard_1.AdminGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_university_dto_1.CreateUniversityDto, Object]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "createUniversity", null);
__decorate([
    (0, common_1.Post)('suggest'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_university_dto_1.SuggestUniversityDto, Object]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "suggestUniversity", null);
__decorate([
    (0, common_1.Post)('suggestions/:id/approve'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, admin_guard_1.AdminGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "approveSuggestion", null);
__decorate([
    (0, common_1.Post)('suggestions/:id/reject'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, admin_guard_1.AdminGuard),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], UniversityController.prototype, "rejectUniversity", null);
UniversityController = __decorate([
    (0, common_1.Controller)('universities'),
    __metadata("design:paramtypes", [university_service_1.default])
], UniversityController);
exports.default = UniversityController;
//# sourceMappingURL=university.controller.js.map