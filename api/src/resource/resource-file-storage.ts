import { Inject, Injectable, Optional } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
  ObjectStorageService,
  S3_CLIENT,
} from '../storage/object-storage.service';
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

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

/** Rejects absolute, drive-qualified, dot-segment, and backslash keys. */
export function isSafeStorageKey(key: string): boolean {
  if (!key || key.length > 500) return false;
  if (key.startsWith('/') || /[\\\0]/.test(key)) return false;
  if (/^[a-z]:/i.test(key)) return false;
  return key
    .split('/')
    .every((part) => part !== '' && part !== '.' && part !== '..');
}

export class LocalResourceFileStorage implements ResourceFileStorage {
  private readonly dir: string;

  constructor(dir: string = LOCAL_DIR) {
    this.dir = path.resolve(dir);
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  private resolveKey(key: string): string {
    if (!isSafeStorageKey(key)) {
      throw new Error('Invalid storage key');
    }
    const filePath = path.resolve(this.dir, key);
    if (
      filePath !== this.dir &&
      !filePath.startsWith(`${this.dir}${path.sep}`)
    ) {
      throw new Error('Invalid storage key');
    }
    return filePath;
  }

  async put(key: string, buffer: Buffer): Promise<void> {
    const filePath = this.resolveKey(key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, buffer);
  }

  async get(key: string): Promise<Buffer | null> {
    const filePath = this.resolveKey(key);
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
    if (!isSafeStorageKey(key)) {
      throw new Error('Invalid storage key');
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
    if (!isSafeStorageKey(key)) {
      throw new Error('Invalid storage key');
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
  return s3Enabled
    ? new S3ResourceFileStorage()
    : new LocalResourceFileStorage();
}
