export const permissionNames = {
  ads: {
    create: 'ads:create',
    updateOwn: 'ads:update-own',
    deleteOwn: 'ads:delete-own',
  },
  bookings: {
    create: 'bookings:create',
    manageOwn: 'bookings:manage-own',
  },
  admin: {
    manageUsers: 'admin:manage-users',
    moderateContent: 'admin:moderate-content',
  },
} as const;

export type PermissionName = {
  [
    Category in keyof typeof permissionNames
  ]: (typeof permissionNames)[Category][keyof (typeof permissionNames)[Category]];
}[keyof typeof permissionNames];
