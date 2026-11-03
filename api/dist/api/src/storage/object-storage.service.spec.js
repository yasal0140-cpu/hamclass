"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const common_1 = require("@nestjs/common");
const object_storage_service_1 = require("./object-storage.service");
jest.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: jest.fn(),
}));
describe('ObjectStorageService', () => {
    const client = { send: jest.fn() };
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        service = new object_storage_service_1.ObjectStorageService(client);
    });
    it('creates a missing bucket and stores objects without public ACLs', async () => {
        client.send
            .mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } })
            .mockResolvedValue({});
        await expect(service.putPrivateObject('resources/notes.pdf', Buffer.from('file'), 'application/pdf')).resolves.toEqual({ key: 'resources/notes.pdf' });
        expect(client.send.mock.calls[0][0]).toBeInstanceOf(client_s3_1.HeadBucketCommand);
        expect(client.send.mock.calls[1][0]).toBeInstanceOf(client_s3_1.CreateBucketCommand);
        const putCommand = client.send.mock.calls[2][0];
        expect(putCommand.input).toMatchObject({
            Key: 'resources/notes.pdf',
            ContentType: 'application/pdf',
        });
        expect(putCommand.input.ACL).toBeUndefined();
    });
    it('creates short-lived private download URLs', async () => {
        jest.mocked(s3_request_presigner_1.getSignedUrl).mockResolvedValue('https://minio.local/private');
        await expect(service.createPrivateDownloadUrl('resources/notes.pdf', 60)).resolves.toBe('https://minio.local/private');
        expect(s3_request_presigner_1.getSignedUrl).toHaveBeenCalledWith(client, expect.any(Object), {
            expiresIn: 60,
        });
    });
    it.each(['', '/absolute', 'folder/../secret'])('rejects unsafe object key %s', async (key) => {
        await expect(service.putPrivateObject(key, Buffer.from('file'), 'application/pdf')).rejects.toThrow('Object key must be a non-empty relative path');
        expect(client.send).not.toHaveBeenCalled();
    });
    it('rejects download URLs longer than fifteen minutes', async () => {
        await expect(service.createPrivateDownloadUrl('resources/notes.pdf', 901)).rejects.toThrow('Download URL expiry must be between 1 and 900 seconds');
    });
    it('fails explicitly when storage is disabled without affecting app startup', async () => {
        const disabledService = new object_storage_service_1.ObjectStorageService(undefined);
        await expect(disabledService.putPrivateObject('resources/notes.pdf', Buffer.from('file'), 'application/pdf')).rejects.toThrow(common_1.ServiceUnavailableException);
        await expect(disabledService.createPrivateDownloadUrl('resources/notes.pdf')).rejects.toThrow(common_1.ServiceUnavailableException);
    });
});
//# sourceMappingURL=object-storage.service.spec.js.map