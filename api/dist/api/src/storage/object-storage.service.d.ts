import { S3Client } from '@aws-sdk/client-s3';
export declare const S3_CLIENT = "S3_CLIENT";
export declare class ObjectStorageService {
    private readonly client?;
    constructor(client?: S3Client | undefined);
    putPrivateObject(key: string, body: Uint8Array, contentType: string): Promise<{
        key: string;
    }>;
    createPrivateDownloadUrl(key: string, expiresInSeconds?: number): Promise<string>;
    private validateKey;
    private getClient;
}
