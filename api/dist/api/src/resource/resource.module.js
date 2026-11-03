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
const resource_controller_1 = __importDefault(require("./resource.controller"));
const resource_service_1 = __importDefault(require("./resource.service"));
const prisma_service_1 = require("../prisma/prisma.service");
let ResourceModule = class ResourceModule {
};
ResourceModule = __decorate([
    (0, common_1.Module)({
        controllers: [resource_controller_1.default],
        providers: [resource_service_1.default, prisma_service_1.PrismaService],
        exports: [resource_service_1.default],
    })
], ResourceModule);
exports.default = ResourceModule;
//# sourceMappingURL=resource.module.js.map