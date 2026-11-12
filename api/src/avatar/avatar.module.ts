import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import AvatarController from './avatar.controller';
import AvatarService, {
  AVATAR_STORAGE,
  LocalAvatarStorage,
} from './avatar.service';

@Module({
  controllers: [AvatarController],
  providers: [
    AvatarService,
    PrismaService,
    { provide: AVATAR_STORAGE, useFactory: () => new LocalAvatarStorage() },
  ],
  exports: [AvatarService],
})
export default class AvatarModule {}
