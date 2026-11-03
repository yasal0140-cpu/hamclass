export declare const permissionNames: {
    readonly ads: {
        readonly create: "ads:create";
        readonly updateOwn: "ads:update-own";
        readonly deleteOwn: "ads:delete-own";
    };
    readonly bookings: {
        readonly create: "bookings:create";
        readonly manageOwn: "bookings:manage-own";
    };
    readonly admin: {
        readonly manageUsers: "admin:manage-users";
        readonly moderateContent: "admin:moderate-content";
    };
};
export type PermissionName = {
    [Category in keyof typeof permissionNames]: (typeof permissionNames)[Category][keyof (typeof permissionNames)[Category]];
}[keyof typeof permissionNames];
