import { Permission } from './permissions';
export declare const REQUIRED_PERMISSIONS = "required-permissions";
export declare const RequirePermissions: (...permissions: Permission[]) => import("@nestjs/common").CustomDecorator<string>;
