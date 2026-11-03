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
const class_validator_1 = require("class-validator");
const public_text_validator_1 = require("../../shared/public-text.validator");
class CreateResourceDto {
}
exports.default = CreateResourceDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "userId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, public_text_validator_1.IsAllowedPublicText)(),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, public_text_validator_1.IsAllowedPublicText)(),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "course", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['book', 'notes', 'summary']),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['new', 'good', 'fair']),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "condition", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateResourceDto.prototype, "price", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateResourceDto.prototype, "isDigital", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, public_text_validator_1.IsAllowedPublicText)(),
    __metadata("design:type", String)
], CreateResourceDto.prototype, "description", void 0);
//# sourceMappingURL=create-resource.dto.js.map