import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from './analytics.service';

/**
 * Global so domain services can record best-effort funnel events without
 * importing a provider into every feature module.
 */
@Global()
@Module({
  providers: [AnalyticsService, PrismaService],
  exports: [AnalyticsService],
})
export default class AnalyticsModule {}
