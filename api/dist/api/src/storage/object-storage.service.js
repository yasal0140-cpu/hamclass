"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ObjectStorageService = exports.S3_CLIENT = void 0;
const common_1 = require("@nestjs/common");
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const bucketName = process.env.S3_BUCKET || 'course-resources';
exports.S3_CLIENT = 'S3_CLIENT';
let ObjectStorageService = class ObjectStorageService {
    constructor(client) {
        this.client = client;
    }
    async putPrivateObject(key, body, contentType) {
        this.validateKey(key);
        const client = this.getClient();
        try {
            await client.send(new client_s3_1.HeadBucketCommand({ Bucket: bucketName }));
        }
        catch (error) {
            const status = typeof error === 'object' && error !== null && '$metadata' in error
                ? error.$metadata
                    ?.httpStatusCode
                : undefined;
            if (status !== 404) {
                throw error;
            }
            await client.send(new client_s3_1.CreateBucketCommand({ Bucket: bucketName }));
        }
        await client.send(new client_s3_1.PutObjectCommand({
            Bucket: bucketName,
            Key: key,
            Body: body,
            ContentType: contentType,
        }));
        return { key };
    }
    async createPrivateDownloadUrl(key, expiresInSeconds = 300) {
        this.validateKey(key);
        if (!Number.isInteger(expiresInSeconds) ||
            expiresInSeconds < 1 ||
            expiresInSeconds > 900) {
            throw new common_1.BadRequestException('Download URL expiry must be between 1 and 900 seconds');
        }
        const client = this.getClient();
        return (0, s3_request_presigner_1.getSignedUrl)(client, new client_s3_1.GetObjectCommand({
            Bucket: bucketName,
            Key: key,
        }), { expiresIn: expiresInSeconds });
    }
    validateKey(key) {
        if (!key.trim() || key.startsWith('/') || key.split('/').includes('..')) {
            throw new common_1.BadRequestException('Object key must be a non-empty relative path');
        }
    }
    getClient() {
        if (!this.client) {
            throw new common_1.ServiceUnavailableException('S3-compatible storage is disabled');
        }
        return this.client;
    }
};
exports.ObjectStorageService = ObjectStorageService;
exports.ObjectStorageService = ObjectStorageService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Optional)()),
    __param(0, (0, common_1.Inject)(exports.S3_CLIENT)),
    __metadata("design:paramtypes", [client_s3_1.S3Client])
], ObjectStorageService);
//# sourceMappingURL=object-storage.service.js.map