import { Inject, Injectable, Optional } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
  ObjectStorageService,
  S3_CLIENT,
} from '../storage/object-storage.service';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

/**
 * Private storage for resource original files (phase 12).
 *
 * Files are never exposed through a public web root:
 *  - local mode writes to `api/private-storage/resources` (outside the Next.js
 *    web root), selected when S3 is disabled (default);
 *  - S3 mode writes to a private bucket and reads objects back server-side.
 *
 * The driver is selected by env: `S3_ENABLED=true` selects S3/MinIO, otherwise
 * the local-disk adapter is used.
 */
export const RESOURCE_FILE_STORAGE = 'RESOURCE_FILE_STORAGE';

export interface ResourceFileStorage {
  put(key: string, buffer: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
}

const LOCAL_DIR =
  process.env.RESOURCE_STORAGE_DIR ||
  path.join(process.cwd(), 'private-storage', 'resources');

export class LocalResourceFileStorage implements ResourceFileStorage {
  private readonly dir: string;

  constructor(dir: string = LOCAL_DIR) {
    this.dir = dir;
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  async put(key: string, buffer: Buffer): Promise<void> {
    if (key.startsWith('/') || key.split('/').includes('..')) {
      throw new Error('Invalid storage key');
    }
    const filePath = path.join(this.dir, key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, buffer);
  }

  async get(key: string): Promise<Buffer | null> {
    if (key.startsWith('/') || key.split('/').includes('..')) {
      throw new Error('Invalid storage key');
    }
    const filePath = path.join(this.dir, key);
    if (!fs.existsSync(filePath)) {
      return null;
    }
    return fs.promises.readFile(filePath);
  }
}

@Injectable()
export class S3ResourceFileStorage implements ResourceFileStorage {
  constructor(
    @Optional() @Inject(S3_CLIENT) private readonly client?: S3Client,
  ) {}

  private bucket() {
    return process.env.S3_BUCKET || 'course-resources';
  }

  async put(key: string, buffer: Buffer, contentType: string): Promise<void> {
    if (!this.client) {
      throw new Error('S3 client is not configured');
    }
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket(),
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
  }

  async get(key: string): Promise<Buffer | null> {
    if (!this.client) {
      throw new Error('S3 client is not configured');
    }
    try {
      const response = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket(), Key: key }),
      );
      const bytes = await response.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { name?: string }).name === 'NoSuchKey'
      ) {
        return null;
      }
      throw error;
    }
  }
}

export function createResourceFileStorage(
  s3Enabled: boolean = process.env.S3_ENABLED === 'true',
): ResourceFileStorage {
  return s3Enabled ? new S3ResourceFileStorage() : new LocalResourceFileStorage();
}
