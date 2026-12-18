import { BadRequestException } from '@nestjs/common';
import AvatarService, {
  detectMagicMime,
  LocalAvatarStorage,
} from './avatar.service';

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

const mockStorage = {
  put: jest.fn(),
  get: jest.fn(),
  delete: jest.fn(),
};

let service: AvatarService;

beforeEach(() => {
  jest.resetAllMocks();
  service = new AvatarService(mockPrismaService as any, mockStorage as any);
});

describe('detectMagicMime', () => {
  it('detects JPEG magic bytes', () => {
    expect(detectMagicMime(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe(
      'image/jpeg',
    );
  });

  it('detects PNG magic bytes', () => {
    expect(detectMagicMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe(
      'image/png',
    );
  });

  it('detects WebP magic bytes', () => {
    expect(
      detectMagicMime(
        Buffer.from([
          0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42,
          0x50,
        ]),
      ),
    ).toBe('image/webp');
  });

  it('returns null for unknown bytes', () => {
    expect(detectMagicMime(Buffer.from([0x00, 0x00, 0x00, 0x00]))).toBeNull();
    expect(detectMagicMime(Buffer.from([0x3c, 0x3f, 0x78, 0x6d]))).toBeNull(); // XML
  });
});

describe('LocalAvatarStorage', () => {
  it('puts, gets, and deletes files', async () => {
    const dir = './test-avatars';
    const storage = new LocalAvatarStorage(dir);
    await storage.put('test/file.webp', Buffer.from('data'), 'image/webp');
    const result = await storage.get('test/file.webp');
    expect(result?.buffer.toString()).toBe('data');
    expect(result?.contentType).toBe('image/webp');
    await storage.delete('test/file.webp');
    expect(await storage.get('test/file.webp')).toBeNull();
  });

  it('rejects traversal and absolute keys', async () => {
    const storage = new LocalAvatarStorage('./test-avatars');
    for (const key of [
      '../api/.env',
      '../../api/.env',
      'avatars/../../api/.env',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      'avatars\\..\\secret.webp',
    ]) {
      await expect(storage.get(key)).rejects.toThrow(
        'Invalid avatar storage key',
      );
      await expect(
        storage.put(key, Buffer.from('x'), 'image/webp'),
      ).rejects.toThrow('Invalid avatar storage key');
    }
  });
});

describe('AvatarService.validateFile', () => {
  it('rejects non-image MIME types', () => {
    // Access private method via casting
    const validateFile = (service as any).validateFile.bind(service);
    expect(() => validateFile(Buffer.from('data'), 'text/html')).toThrow(
      BadRequestException,
    );
    expect(() => validateFile(Buffer.from('data'), 'image/svg+xml')).toThrow(
      BadRequestException,
    );
  });

  it('rejects oversized files', () => {
    const validateFile = (service as any).validateFile.bind(service);
    const oversized = Buffer.alloc(3 * 1024 * 1024);
    expect(() => validateFile(oversized, 'image/png')).toThrow(
      BadRequestException,
    );
  });

  it('rejects mismatched magic bytes', () => {
    const validateFile = (service as any).validateFile.bind(service);
    // PNG MIME but JPEG magic bytes
    expect(() =>
      validateFile(Buffer.from([0xff, 0xd8, 0xff, 0x00]), 'image/png'),
    ).toThrow(BadRequestException);
  });

  it('rejects undetectable magic bytes', () => {
    const validateFile = (service as any).validateFile.bind(service);
    expect(
      () => validateFile(Buffer.from([0x3c, 0x3f, 0x78, 0x6d]), 'image/png'), // XML
    ).toThrow(BadRequestException);
  });
});

describe('uploadAvatar', () => {
  const validBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]); // PNG magic bytes
  const userId = 'user-1';

  it('uploads avatar and returns URL', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: userId,
      photo: null,
    });
    mockPrismaService.user.update.mockResolvedValue({
      id: userId,
      photo: 'key',
    });
    mockStorage.put.mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'processImage')
      .mockResolvedValue(Buffer.from('processed'));

    const result = await service.uploadAvatar(
      userId,
      validBuffer,
      'image/png',
      'test.png',
    );
    expect(result.avatarUrl).toMatch(/^\/api\/v1\/avatar\/avatars%2F/);
    expect(mockStorage.put).toHaveBeenCalledWith(
      expect.stringMatching(/^avatars\/[0-9a-f-]{36}\.webp$/),
      Buffer.from('processed'),
      'image/webp',
    );
  });

  it('rejects a malformed image with 400 instead of a server error', async () => {
    await expect(
      service.uploadAvatar(userId, validBuffer, 'image/png', 'broken.png'),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws when user not found', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue(null);
    jest
      .spyOn(service as any, 'processImage')
      .mockResolvedValue(Buffer.from('processed'));
    await expect(
      service.uploadAvatar(userId, validBuffer, 'image/png', 'test.png'),
    ).rejects.toThrow(BadRequestException);
  });

  it('replaces existing avatar', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: userId,
      photo: 'old-key.webp',
    });
    mockPrismaService.user.update.mockResolvedValue({
      id: userId,
      photo: 'key',
    });
    mockStorage.put.mockResolvedValue(undefined);
    mockStorage.delete.mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'processImage')
      .mockResolvedValue(Buffer.from('processed'));

    await service.uploadAvatar(userId, validBuffer, 'image/png', 'test.png');
    expect(mockStorage.delete).toHaveBeenCalledWith('old-key.webp');
  });
});

describe('deleteAvatar', () => {
  it('deletes avatar and returns message', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: 'user-1',
      photo: 'avatar-key.webp',
    });
    mockPrismaService.user.update.mockResolvedValue({});
    mockStorage.delete.mockResolvedValue(undefined);

    const result = await service.deleteAvatar('user-1');
    expect(result.message).toBe('Avatar removed');
    expect(mockStorage.delete).toHaveBeenCalledWith('avatar-key.webp');
    expect(mockPrismaService.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { photo: null },
    });
  });

  it('throws when user not found', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue(null);
    await expect(service.deleteAvatar('missing')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('does nothing when user has no avatar', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      id: 'user-1',
      photo: null,
    });
    mockPrismaService.user.update.mockResolvedValue({});

    const result = await service.deleteAvatar('user-1');
    expect(result.message).toBe('Avatar removed');
    expect(mockStorage.delete).not.toHaveBeenCalled();
  });
});

describe('getAvatar', () => {
  it('returns avatar data', async () => {
    mockStorage.get.mockResolvedValue({
      buffer: Buffer.from('data'),
      contentType: 'image/webp',
    });
    const result = await service.getAvatar('key.webp');
    expect(result?.buffer.toString()).toBe('data');
    expect(result?.contentType).toBe('image/webp');
  });

  it('rejects traversal keys before touching storage', async () => {
    for (const key of [
      '../api/.env',
      '../../api/.env',
      'avatars/../../api/.env',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
    ]) {
      await expect(service.getAvatar(key)).resolves.toBeNull();
    }
    expect(mockStorage.get).not.toHaveBeenCalled();
  });

  it('returns null when avatar not found', async () => {
    mockStorage.get.mockResolvedValue(null);
    const result = await service.getAvatar('missing.webp');
    expect(result).toBeNull();
  });
});
