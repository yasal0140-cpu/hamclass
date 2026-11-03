export type AppRole = 'user' | 'moderator' | 'finance-admin' | 'super-admin';
export type Permission = 'users:suspend' | 'users:activate' | 'users:read' | 'ads:moderate' | 'reports:read' | 'commission:manage' | 'bookings:read' | 'payments:read' | 'metrics:read';
export declare function hasPermission(roles: readonly string[], permission: Permission): boolean;
export declare function assertPermission(roles: readonly string[], permission: Permission): void;
