import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/**
 * Global because almost every domain service sends transactional email.
 * Importing one global module avoids re-importing Prisma/transport in every
 * feature module.
 */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export default class MailModule {}
