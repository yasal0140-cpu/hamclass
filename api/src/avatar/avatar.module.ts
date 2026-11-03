import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import AvatarController from './avatar.controller';
import AvatarService, { LocalAvatarStorage } from './avatar.service';

@Module({
  controllers: [AvatarController],
  providers: [AvatarService, PrismaService, LocalAvatarStorage],
  exports: [AvatarService],
})
export default class AvatarModule {}
