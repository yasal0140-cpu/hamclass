import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { getRequiredJwtSecret } from '../config/jwt-secret';
import { readSessionCookie } from './session-cookie';
import { treatEmailAsVerified } from '../config/demo-flags';

const ASSIGNED_ROLES = new Set([
  'user',
  'moderator',
  'support',
  'finance-admin',
  'super-admin',
]);

function extractSessionToken(request: { headers?: { cookie?: string } }) {
  return readSessionCookie(request);
}

@Injectable()
export default class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([extractSessionToken]),
      ignoreExpiration: false,
      secretOrKey: getRequiredJwtSecret(process.env.JWT_SECRET),
      passReqToCallback: true,
    });
  }

  async validate(
    request: { path: string; headers?: { cookie?: string } },
    payload: { sub: string; sid?: string },
  ) {
    const token = extractSessionToken(request);
    if (!token || !payload.sid) {
      throw new UnauthorizedException('Session is invalid');
    }

    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      include: {
        user: { include: { userRoles: { include: { role: true } } } },
      },
    });
    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt <= now ||
      session.absoluteExpiresAt <= now ||
      session.tokenHash !==
        createHash('sha256').update(token).digest('hex')
    ) {
      throw new UnauthorizedException('Session is invalid');
    }

    const user = session.user;
    const roles = user.userRoles.map(({ role }) => role.name);
    if (!roles.some((role) => ASSIGNED_ROLES.has(role))) {
      throw new UnauthorizedException('Account role is not assigned');
    }
    if (!treatEmailAsVerified(user.emailVerified)) {
      throw new UnauthorizedException('Email not verified');
    }
    if (user.status !== 'active' || user.deletedAt) {
      throw new UnauthorizedException('Account is not active');
    }

    if (
      !user.adultConfirmedAt &&
      request.path !== '/api/v1/users/confirm-age'
    ) {
      throw new UnauthorizedException('Age confirmation required');
    }

    const refreshed = await this.prisma.session.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        tokenHash: session.tokenHash,
      },
      data: {
        lastActivityAt: now,
        expiresAt: new Date(
          Math.min(now.getTime() + 30 * 60 * 1000, session.absoluteExpiresAt.getTime()),
        ),
      },
    });
    if (refreshed.count !== 1) {
      throw new UnauthorizedException('Session is no longer active');
    }

    const { passwordHash, userRoles: _userRoles, ...result } = user;
    return {
      ...result,
      roles,
      sessionId: session.id,
      reauthenticatedAt: session.reauthenticatedAt,
    };
  }
}
