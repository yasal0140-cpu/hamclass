import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ServiceUnavailableException } from '@nestjs/common';
import { ObjectStorageService } from './object-storage.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
}));

describe('ObjectStorageService', () => {
  const client = { send: jest.fn() };
  let service: ObjectStorageService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ObjectStorageService(client as unknown as S3Client);
  });

  it('creates a missing bucket and stores objects without public ACLs', async () => {
    client.send
      .mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } })
      .mockResolvedValue({});

    await expect(
      service.putPrivateObject(
        'resources/notes.pdf',
        Buffer.from('file'),
        'application/pdf',
      ),
    ).resolves.toEqual({ key: 'resources/notes.pdf' });

    expect(client.send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);
    expect(client.send.mock.calls[1][0]).toBeInstanceOf(CreateBucketCommand);
    const putCommand = client.send.mock.calls[2][0] as PutObjectCommand;
    expect(putCommand.input).toMatchObject({
      Key: 'resources/notes.pdf',
      ContentType: 'application/pdf',
    });
    expect(putCommand.input.ACL).toBeUndefined();
  });

  it('creates short-lived private download URLs', async () => {
    jest.mocked(getSignedUrl).mockResolvedValue('https://minio.local/private');

    await expect(
      service.createPrivateDownloadUrl('resources/notes.pdf', 60),
    ).resolves.toBe('https://minio.local/private');
    expect(getSignedUrl).toHaveBeenCalledWith(client, expect.any(Object), {
      expiresIn: 60,
    });
  });

  it.each(['', '/absolute', 'folder/../secret'])(
    'rejects unsafe object key %s',
    async (key) => {
      await expect(
        service.putPrivateObject(key, Buffer.from('file'), 'application/pdf'),
      ).rejects.toThrow('Object key must be a non-empty relative path');
      expect(client.send).not.toHaveBeenCalled();
    },
  );

  it('rejects download URLs longer than fifteen minutes', async () => {
    await expect(
      service.createPrivateDownloadUrl('resources/notes.pdf', 901),
    ).rejects.toThrow('Download URL expiry must be between 1 and 900 seconds');
  });

  it('fails explicitly when storage is disabled without affecting app startup', async () => {
    const disabledService = new ObjectStorageService(undefined);

    await expect(
      disabledService.putPrivateObject(
        'resources/notes.pdf',
        Buffer.from('file'),
        'application/pdf',
      ),
    ).rejects.toThrow(ServiceUnavailableException);
    await expect(
      disabledService.createPrivateDownloadUrl('resources/notes.pdf'),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
