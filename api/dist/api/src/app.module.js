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
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_module_1 = __importDefault(require("./config/config.module"));
const auth_module_1 = __importDefault(require("./auth/auth.module"));
const user_module_1 = __importDefault(require("./user/user.module"));
const ad_module_1 = __importDefault(require("./ad/ad.module"));
const booking_module_1 = __importDefault(require("./booking/booking.module"));
const payment_module_1 = __importDefault(require("./payment/payment.module"));
const review_module_1 = __importDefault(require("./review/review.module"));
const resource_module_1 = __importDefault(require("./resource/resource.module"));
const notification_module_1 = __importDefault(require("./notification/notification.module"));
const email_verification_module_1 = __importDefault(require("./email-verification/email-verification.module"));
const admin_module_1 = __importDefault(require("./admin/admin.module"));
const profile_module_1 = __importDefault(require("./profile/profile.module"));
const university_module_1 = __importDefault(require("./university/university.module"));
const course_module_1 = __importDefault(require("./course/course.module"));
const storage_module_1 = require("./storage/storage.module");
const redis_module_1 = require("./redis/redis.module");
const health_module_1 = require("./health/health.module");
const request_logging_middleware_1 = require("./logging/request-logging.middleware");
const payout_module_1 = require("./payout/payout.module");
const origin_validation_middleware_1 = require("./auth/origin-validation.middleware");
let AppModule = class AppModule {
    configure(consumer) {
        consumer
            .apply(request_logging_middleware_1.RequestLoggingMiddleware, origin_validation_middleware_1.OriginValidationMiddleware)
            .forRoutes('*');
    }
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_module_1.default,
            auth_module_1.default,
            user_module_1.default,
            ad_module_1.default,
            booking_module_1.default,
            payment_module_1.default,
            review_module_1.default,
            resource_module_1.default,
            notification_module_1.default,
            email_verification_module_1.default,
            admin_module_1.default,
            profile_module_1.default,
            university_module_1.default,
            course_module_1.default,
            storage_module_1.StorageModule,
            redis_module_1.RedisModule,
            payout_module_1.PayoutModule,
            health_module_1.HealthModule,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map