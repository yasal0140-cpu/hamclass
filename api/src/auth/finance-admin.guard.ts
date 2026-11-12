import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class FinanceAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const roles: readonly string[] = request.user?.roles ?? [];
    if (!roles.includes('finance-admin') && !roles.includes('super-admin')) {
      throw new ForbiddenException('Finance-admin access required');
    }
    return true;
  }
}
