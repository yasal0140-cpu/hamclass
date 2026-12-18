import {
  BadRequestException,
  Injectable,
  Inject,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import * as fs from 'fs';
import * as path from 'path';

const AVATAR_DIR = path.join(process.cwd(), 'avatars');
export const AVATAR_STORAGE = 'AVATAR_STORAGE';
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
const MIN_DIMENSION = 50;
const MAX_DIMENSION = 2000;
const AVATAR_SIZE = 400;

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Rejects absolute, drive-qualified, dot-segment, and backslash keys. */
export function isSafeAvatarKey(key: string): boolean {
  if (!key || key.length > 300) return false;
  if (key.startsWith('/') || /[\\\0]/.test(key)) return false;
  if (/^[a-z]:/i.test(key)) return false;
  return key
    .split('/')
    .every((part) => part !== '' && part !== '.' && part !== '..');
}

function isWebp(buffer: Buffer): boolean {
  return (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  );
}

export function detectMagicMime(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (isWebp(buffer)) {
    return 'image/webp';
  }
  return null;
}

export interface AvatarStorage {
  put(key: string, buffer: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ buffer: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

@Injectable()
export class LocalAvatarStorage implements AvatarStorage {
  private dir: string;

  constructor(dir: string = AVATAR_DIR) {
    this.dir = path.resolve(dir);
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  private resolveKey(key: string): string {
    if (!isSafeAvatarKey(key)) {
      throw new Error('Invalid avatar storage key');
    }
    const filePath = path.resolve(this.dir, key);
    if (
      filePath !== this.dir &&
      !filePath.startsWith(`${this.dir}${path.sep}`)
    ) {
      throw new Error('Invalid avatar storage key');
    }
    return filePath;
  }

  async put(key: string, buffer: Buffer, contentType: string): Promise<void> {
    const filePath = this.resolveKey(key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, buffer);
  }

  async get(
    key: string,
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    const filePath = this.resolveKey(key);
    if (!fs.existsSync(filePath)) return null;
    const buffer = await fs.promises.readFile(filePath);
    // Trust the bytes, not the extension: all new avatars are re-encoded WebP,
    // while legacy files may still carry their original extension.
    const detected = detectMagicMime(buffer);
    const ext = path.extname(key).toLowerCase();
    const contentType =
      detected ??
      (ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'application/octet-stream');
    return { buffer, contentType };
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveKey(key);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }
}

@Injectable()
export default class AvatarService {
  private storage: AvatarStorage;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AVATAR_STORAGE)
    @Optional()
    storage?: AvatarStorage,
  ) {
    this.storage = storage ?? new LocalAvatarStorage();
  }

  private validateFile(buffer: Buffer, mimeType: string): void {
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are allowed',
      );
    }

    if (buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('Avatar file must be smaller than 2 MB');
    }

    const magicMime = detectMagicMime(buffer);
    if (!magicMime) {
      throw new BadRequestException('Unable to detect image type');
    }
    if (magicMime !== mimeType) {
      throw new BadRequestException(
        'File type does not match the actual image content',
      );
    }
  }

  private async processImage(buffer: Buffer): Promise<Buffer> {
    let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
    try {
      metadata = await sharp(buffer).metadata();
    } catch {
      throw new BadRequestException('Invalid image file');
    }
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;

    if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
      throw new BadRequestException(
        `Avatar must be at least ${MIN_DIMENSION}x${MIN_DIMENSION} pixels`,
      );
    }
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new BadRequestException(
        `Avatar must be at most ${MAX_DIMENSION}x${MAX_DIMENSION} pixels`,
      );
    }

    try {
      return await sharp(buffer)
        .resize(AVATAR_SIZE, AVATAR_SIZE, {
          fit: 'cover',
          position: 'centre',
        })
        .toFormat('webp', { quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException('Invalid image file');
    }
  }

  private generateKey(): string {
    // The processed output is always WebP; keeping the original extension
    // would make the served Content-Type disagree with the bytes.
    return `avatars/${uuidv4()}.webp`;
  }

  async uploadAvatar(
    userId: string,
    buffer: Buffer,
    mimeType: string,
    _originalName: string,
  ): Promise<{ avatarUrl: string }> {
    this.validateFile(buffer, mimeType);

    const processed = await this.processImage(buffer);
    const key = this.generateKey();

    await this.storage.put(key, processed, 'image/webp');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, photo: true },
    });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.photo) {
      await this.deleteAvatarKey(user.photo);
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { photo: key },
    });

    return { avatarUrl: `/api/v1/avatar/${encodeURIComponent(key)}` };
  }

  async deleteAvatar(userId: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, photo: true },
    });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.photo) {
      await this.deleteAvatarKey(user.photo);
      await this.prisma.user.update({
        where: { id: userId },
        data: { photo: null },
      });
    }

    return { message: 'Avatar removed' };
  }

  private async deleteAvatarKey(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      // Ignore storage errors during cleanup
    }
  }

  async getAvatar(
    key: string,
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    if (!isSafeAvatarKey(key)) return null;
    return this.storage.get(key);
  }
}
