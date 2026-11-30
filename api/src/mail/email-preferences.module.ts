import { Module } from '@nestjs/common';
import EmailPreferencesController from './email-preferences.controller';
import { EmailPreferencesService } from './email-preferences.service';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [EmailPreferencesController],
  providers: [EmailPreferencesService, PrismaService],
  exports: [EmailPreferencesService],
})
export default class EmailPreferencesModule {}
