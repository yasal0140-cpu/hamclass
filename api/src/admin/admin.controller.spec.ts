import { GUARDS_METADATA } from '@nestjs/common/constants';
import AdminController from './admin.controller';
import { AdminGuard } from '../auth/admin.guard';
import { AuthGuard } from '../auth/auth.guard';

describe('AdminController authorization', () => {
  it('requires authentication and the admin role for admin endpoints', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
      AuthGuard,
      AdminGuard,
    ]);
  });
});
