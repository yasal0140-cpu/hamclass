import * as fs from 'fs';
import * as path from 'path';
import {
  LocalResourceFileStorage,
  ResourceFileStorage,
  isSafeStorageKey,
} from './resource-file-storage';

describe('isSafeStorageKey', () => {
  it('accepts server-generated resource keys', () => {
    expect(
      isSafeStorageKey(
        'resources/7f3a1b2c-0000-4000-8000-000000000000/file.pdf',
      ),
    ).toBe(true);
  });

  it('rejects traversal, absolute, drive, and backslash keys', () => {
    for (const key of [
      '../api/.env',
      '../../api/.env',
      'resources/../../api/.env',
      'resources\\..\\..\\api\\.env',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      '',
      'resources//file.pdf',
    ]) {
      expect(isSafeStorageKey(key)).toBe(false);
    }
  });
});

describe('LocalResourceFileStorage', () => {
  const dir = path.join(process.cwd(), 'test-resource-storage');
  let storage: ResourceFileStorage;

  beforeEach(() => {
    storage = new LocalResourceFileStorage(dir);
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('puts and gets files inside the storage directory', async () => {
    await storage.put(
      'resources/resource-1/file.pdf',
      Buffer.from('pdf'),
      'application/pdf',
    );
    const result = await storage.get('resources/resource-1/file.pdf');
    expect(result?.toString()).toBe('pdf');
    expect(await storage.get('resources/resource-1/missing.pdf')).toBeNull();
  });

  it('rejects keys that escape the storage directory', async () => {
    for (const key of [
      '../api/.env',
      'resources/../../api/.env',
      'resources\\..\\..\\api\\.env',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
    ]) {
      await expect(storage.get(key)).rejects.toThrow('Invalid storage key');
      await expect(
        storage.put(key, Buffer.from('x'), 'application/pdf'),
      ).rejects.toThrow('Invalid storage key');
    }
  });
});
