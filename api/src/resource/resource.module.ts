import { Module } from '@nestjs/common';
import ResourceController from './resource.controller';
import ResourceService from './resource.service';
import { ResourceFileService } from './resource-file.service';
import {
  RESOURCE_FILE_STORAGE,
  createResourceFileStorage,
} from './resource-file-storage';
import { StorageModule } from '../storage/storage.module';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  imports: [StorageModule],
  controllers: [ResourceController],
  providers: [
    PrismaService,
    ResourceService,
    ResourceFileService,
    {
      provide: RESOURCE_FILE_STORAGE,
      useFactory: () =>
        createResourceFileStorage(process.env.S3_ENABLED === 'true'),
    },
  ],
  exports: [ResourceService, ResourceFileService],
})
export default class ResourceModule {}
