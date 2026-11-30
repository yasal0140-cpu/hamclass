import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpsEventsService } from './ops-events.service';

/**
 * Global so any domain service can record a sanitized operational outcome
 * without importing an observability provider into every feature module.
 */
@Global()
@Module({
  providers: [OpsEventsService, PrismaService],
  exports: [OpsEventsService],
})
export default class ObservabilityModule {}
