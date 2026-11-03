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
const jwt_1 = require("@nestjs/jwt");
const jwt_strategy_1 = __importDefault(require("./jwt.strategy"));
const prisma_service_1 = require("../prisma/prisma.service");
const jwt_secret_1 = require("../config/jwt-secret");
const session_service_1 = require("./session.service");
let AuthModule = class AuthModule {
};
AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [
            jwt_1.JwtModule.register({
                secret: (0, jwt_secret_1.getRequiredJwtSecret)(process.env.JWT_SECRET),
                signOptions: { expiresIn: '7d' },
            }),
        ],
        providers: [jwt_strategy_1.default, prisma_service_1.PrismaService, session_service_1.SessionService],
        exports: [jwt_strategy_1.default, session_service_1.SessionService, jwt_1.JwtModule],
    })
], AuthModule);
exports.default = AuthModule;
//# sourceMappingURL=auth.module.js.map