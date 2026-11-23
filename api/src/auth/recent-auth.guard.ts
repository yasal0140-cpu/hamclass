import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** Sensitive actions accept a password confirmation made within this window. */
export const RECENT_AUTH_WINDOW_MS = 15 * 60 * 1000;

/**
 * Guards sensitive admin mutations. A normal login sets the marker, so the
 * first 15 minutes need no extra prompt; after that the client calls
 * `POST /api/v1/users/reauthenticate` with the account password.
 */
@Injectable()
export class RecentAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const reauthenticatedAt: unknown = request.user?.reauthenticatedAt;
    const timestamp =
      reauthenticatedAt instanceof Date
        ? reauthenticatedAt.getTime()
        : typeof reauthenticatedAt === 'string'
          ? new Date(reauthenticatedAt).getTime()
          : Number.NaN;
    if (!Number.isFinite(timestamp) || Date.now() - timestamp > RECENT_AUTH_WINDOW_MS) {
      throw new ForbiddenException(
        'Recent password confirmation required for this action',
      );
    }
    return true;
  }
}
