import { Global, Module } from '@nestjs/common';
import EmailEventsController from './email-events.controller';
import { OutboxService } from './outbox.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Global because domain services enqueue email inside their own transactions;
 * the module is imported once in AppModule and its worker/controller live there.
 */
@Global()
@Module({
  controllers: [EmailEventsController],
  providers: [OutboxService, PrismaService],
  exports: [OutboxService],
})
export default class OutboxModule {}
