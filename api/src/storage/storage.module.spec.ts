import { ObjectStorageService, S3_CLIENT } from './object-storage.service';
import { StorageModule } from './storage.module';

describe('StorageModule', () => {
  it('provides storage without constructing an S3 client when disabled', () => {
    const providers = Reflect.getMetadata('providers', StorageModule);

    expect(providers).toContain(ObjectStorageService);
    expect(providers).not.toContainEqual(
      expect.objectContaining({ provide: S3_CLIENT }),
    );
  });
});
