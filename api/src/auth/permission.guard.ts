import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermission, Permission } from './permissions';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const required =
      this.reflector.getAllAndOverride<Permission[]>(REQUIRED_PERMISSIONS, [
        context.getHandler(),
        context.getClass(),
      ]);
    const request = context.switchToHttp().getRequest();
    if (!required?.length) {
      return true;
    }
    const roles: string[] = request.user?.roles || [];
    if (!required.some((permission) => hasPermission(roles, permission))) {
      throw new ForbiddenException('You do not have permission for this action');
    }
    return true;
  }
}
