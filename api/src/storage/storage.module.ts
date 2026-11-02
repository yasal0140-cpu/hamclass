import { Module } from '@nestjs/common';
import { S3Client } from '@aws-sdk/client-s3';
import { ObjectStorageService, S3_CLIENT } from './object-storage.service';

const s3Enabled = process.env.S3_ENABLED === 'true';

@Module({
  providers: [
    ...(s3Enabled
      ? [
          {
            provide: S3_CLIENT,
            useFactory: () =>
              new S3Client({
                endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
                region: process.env.S3_REGION || 'us-east-1',
                forcePathStyle: true,
                credentials: {
                  accessKeyId: process.env.S3_ACCESS_KEY_ID || 'course-local',
                  secretAccessKey:
                    process.env.S3_SECRET_ACCESS_KEY || 'course-project-only',
                },
              }),
          },
        ]
      : []),
    ObjectStorageService,
  ],
  exports: [ObjectStorageService],
})
export class StorageModule {}
