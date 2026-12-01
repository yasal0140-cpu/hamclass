import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import ConfigModule from './config/config.module';
import AuthModule from './auth/auth.module';
import UserModule from './user/user.module';
import AdModule from './ad/ad.module';
import BookingModule from './booking/booking.module';
import PaymentModule from './payment/payment.module';
import ReviewModule from './review/review.module';
import ResourceModule from './resource/resource.module';
import NotificationModule from './notification/notification.module';
import EmailVerificationModule from './email-verification/email-verification.module';
import AdminModule from './admin/admin.module';
import ProfileModule from './profile/profile.module';
import UniversityModule from './university/university.module';
import CourseModule from './course/course.module';
import { StorageModule } from './storage/storage.module';
import { RedisModule } from './redis/redis.module';
import { HealthModule } from './health/health.module';
import { RequestLoggingMiddleware } from './logging/request-logging.middleware';
import { PayoutModule } from './payout/payout.module';
import { OriginValidationMiddleware } from './auth/origin-validation.middleware';
import { SecurityHeadersMiddleware } from './security/security-headers.middleware';
import { HttpsEnforcementMiddleware } from './security/https-enforcement.middleware';
import AvatarModule from './avatar/avatar.module';
import ReportModule from './report/report.module';
import AuditModule from './audit/audit.module';
import SettingsModule from './settings/settings.module';
import MailModule from './mail/mail.module';
import OutboxModule from './mail/outbox.module';
import EmailPreferencesModule from './mail/email-preferences.module';
import AnalyticsModule from './analytics/analytics.module';
import ObservabilityModule from './observability/observability.module';

@Module({
  imports: [
    ConfigModule,
    MailModule,
    OutboxModule,
    EmailPreferencesModule,
    AnalyticsModule,
    ObservabilityModule,
    AuditModule,
    SettingsModule,
    AuthModule,
    UserModule,
    AdModule,
    BookingModule,
    PaymentModule,
    ReviewModule,
    ResourceModule,
    NotificationModule,
    EmailVerificationModule,
    AdminModule,
    ProfileModule,
    UniversityModule,
    CourseModule,
    StorageModule,
    RedisModule,
    PayoutModule,
    HealthModule,
    AvatarModule,
    ReportModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestLoggingMiddleware, OriginValidationMiddleware)
      .forRoutes('*');
  }
}
