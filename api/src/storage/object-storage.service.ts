import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const bucketName = process.env.S3_BUCKET || 'course-resources';
export const S3_CLIENT = 'S3_CLIENT';

@Injectable()
export class ObjectStorageService {
  constructor(@Inject(S3_CLIENT) private readonly client: S3Client) {}

  async putPrivateObject(key: string, body: Uint8Array, contentType: string) {
    this.validateKey(key);

    try {
      await this.client.send(new HeadBucketCommand({ Bucket: bucketName }));
    } catch (error) {
      const status =
        typeof error === 'object' && error !== null && '$metadata' in error
          ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata
              ?.httpStatusCode
          : undefined;
      if (status !== 404) {
        throw error;
      }

      await this.client.send(new CreateBucketCommand({ Bucket: bucketName }));
    }

    await this.client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );

    return { key };
  }

  async createPrivateDownloadUrl(key: string, expiresInSeconds = 300) {
    this.validateKey(key);
    if (
      !Number.isInteger(expiresInSeconds) ||
      expiresInSeconds < 1 ||
      expiresInSeconds > 900
    ) {
      throw new BadRequestException(
        'Download URL expiry must be between 1 and 900 seconds',
      );
    }

    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: bucketName,
        Key: key,
      }),
      { expiresIn: expiresInSeconds },
    );
  }

  private validateKey(key: string) {
    if (!key.trim() || key.startsWith('/') || key.split('/').includes('..')) {
      throw new BadRequestException(
        'Object key must be a non-empty relative path',
      );
    }
  }
}
