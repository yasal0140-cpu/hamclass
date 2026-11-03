import { GUARDS_METADATA } from '@nestjs/common/constants';
import AdminController from './admin.controller';
import { PermissionGuard } from '../auth/permission.guard';
import { REQUIRED_PERMISSIONS } from '../auth/permissions.decorator';
import { AuthGuard } from '../auth/auth.guard';

describe('AdminController authorization', () => {
  it('requires authentication and per-route permission checks', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
      AuthGuard,
      PermissionGuard,
    ]);
  });

  it.each([
    ['suspendUser', 'users:suspend'],
    ['activateUser', 'users:activate'],
    ['getAllUsers', 'users:read'],
    ['setCommission', 'commission:manage'],
    ['disableAd', 'ads:moderate'],
    ['getReports', 'reports:read'],
    ['getAllBookings', 'bookings:read'],
    ['getAllPayments', 'payments:read'],
    ['getPilotMetrics', 'metrics:read'],
  ])('requires %s permission on the route', (method, permission) => {
    const handler = Object.getOwnPropertyDescriptor(
      AdminController.prototype,
      method,
    )?.value;
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual([
      permission,
    ]);
  });
});
