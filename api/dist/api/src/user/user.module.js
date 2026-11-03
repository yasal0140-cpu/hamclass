"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const user_controller_1 = __importDefault(require("./user.controller"));
const user_service_1 = __importDefault(require("./user.service"));
const prisma_service_1 = require("../prisma/prisma.service");
const email_verification_module_1 = __importDefault(require("../email-verification/email-verification.module"));
const auth_module_1 = __importDefault(require("../auth/auth.module"));
const password_reset_service_1 = require("../auth/password-reset.service");
let UserModule = class UserModule {
};
UserModule = __decorate([
    (0, common_1.Module)({
        controllers: [user_controller_1.default],
        providers: [user_service_1.default, password_reset_service_1.PasswordResetService, prisma_service_1.PrismaService],
        exports: [user_service_1.default],
        imports: [auth_module_1.default, email_verification_module_1.default],
    })
], UserModule);
exports.default = UserModule;
//# sourceMappingURL=user.module.js.map