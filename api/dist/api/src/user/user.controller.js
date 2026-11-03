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
const user_service_1 = __importDefault(require("./user.service"));
const create_user_dto_1 = require("./dto/create-user.dto");
const login_dto_1 = require("./dto/login.dto");
const create_user_dto_2 = require("./dto/create-user.dto");
const auth_guard_1 = require("../auth/auth.guard");
const safe_return_to_1 = require("../auth/safe-return-to");
const session_service_1 = require("../auth/session.service");
const password_reset_service_1 = require("../auth/password-reset.service");
const session_cookie_1 = require("../auth/session-cookie");
let UserController = class UserController {
    constructor(userService, sessions, passwordResets) {
        this.userService = userService;
        this.sessions = sessions;
        this.passwordResets = passwordResets;
    }
    async register(dto) {
        return this.userService.create({
            name: dto.name,
            email: dto.email,
            username: dto.username,
            universityId: dto.universityId,
            major: dto.major,
            biography: dto.biography,
            password: dto.password,
            adultConfirmed: dto.adultConfirmed,
            termsAccepted: dto.termsAccepted,
            privacyAccepted: dto.privacyAccepted,
        });
    }
    async confirmAdult(dto, request) {
        return this.userService.confirmAdult(request.user.id, dto.adultConfirmed);
    }
    async login(dto, request, response) {
        const user = await this.userService.authenticate(dto.identifier || dto.email || '', dto.password, request.ip || 'unknown');
        if (!user) {
            throw new common_1.UnauthorizedException('Invalid credentials');
        }
        const session = await this.sessions.createSession({ id: user.id, email: user.email }, (0, session_cookie_1.readSessionCookie)(request));
        (0, session_cookie_1.setSessionCookie)(response, session.token);
        return {
            user: { id: user.id, email: user.email, username: user.username },
            returnTo: (0, safe_return_to_1.getSafeReturnTo)(dto.returnTo, process.env.FRONTEND_URL || 'http://localhost:3000'),
        };
    }
    async logout(request, response) {
        await this.sessions.revokeSession(request.user.id, request.user.sessionId);
        (0, session_cookie_1.clearSessionCookie)(response);
        return { message: 'Signed out' };
    }
    async logoutAll(request, response) {
        await this.sessions.revokeAllSessions(request.user.id);
        (0, session_cookie_1.clearSessionCookie)(response);
        return { message: 'Signed out on all devices' };
    }
    async requestPasswordReset(dto, request) {
        return this.passwordResets.requestReset(dto.email, request.ip || 'unknown');
    }
    async confirmPasswordReset(dto) {
        return this.passwordResets.resetPassword(dto.token, dto.password);
    }
    async findOne(id) {
        return this.userService.findById(id);
    }
};
__decorate([
    (0, common_1.Post)('register'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_user_dto_1.CreateUserDto]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('confirm-age'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_user_dto_1.ConfirmAdultDto, Object]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "confirmAdult", null);
__decorate([
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [login_dto_1.LoginDto, Object, Object]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "login", null);
__decorate([
    (0, common_1.Post)('logout'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "logout", null);
__decorate([
    (0, common_1.Post)('logout-all'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "logoutAll", null);
__decorate([
    (0, common_1.Post)('password-reset'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_user_dto_2.PasswordResetRequestDto, Object]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "requestPasswordReset", null);
__decorate([
    (0, common_1.Post)('password-reset/confirm'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_user_dto_2.PasswordResetConfirmDto]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "confirmPasswordReset", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], UserController.prototype, "findOne", null);
UserController = __decorate([
    (0, common_1.Controller)('users'),
    __metadata("design:paramtypes", [user_service_1.default,
        session_service_1.SessionService,
        password_reset_service_1.PasswordResetService])
], UserController);
exports.default = UserController;
//# sourceMappingURL=user.controller.js.map