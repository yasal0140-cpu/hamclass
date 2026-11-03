"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const object_storage_service_1 = require("./object-storage.service");
const storage_module_1 = require("./storage.module");
describe('StorageModule', () => {
    it('provides storage without constructing an S3 client when disabled', () => {
        const providers = Reflect.getMetadata('providers', storage_module_1.StorageModule);
        expect(providers).toContain(object_storage_service_1.ObjectStorageService);
        expect(providers).not.toContainEqual(expect.objectContaining({ provide: object_storage_service_1.S3_CLIENT }));
    });
});
//# sourceMappingURL=storage.module.spec.js.map