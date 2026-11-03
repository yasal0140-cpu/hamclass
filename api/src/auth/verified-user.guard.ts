import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class VerifiedUserGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const user = context.switchToHttp().getRequest().user;
    if (user?.status !== 'active') {
      throw new ForbiddenException('Account is not active');
    }
    if (!user?.emailVerified) {
      throw new ForbiddenException('Email verification is required');
    }
    if (!user?.adultConfirmedAt) {
      throw new ForbiddenException('Age confirmation is required');
    }
    return true;
  }
}
