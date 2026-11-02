import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { getRequiredJwtSecret } from '../config/jwt-secret';

@Injectable()
export default class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getRequiredJwtSecret(process.env.JWT_SECRET),
      passReqToCallback: true,
    });
  }

  async validate(
    request: { path: string },
    payload: { sub: string; email: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException('Email not verified');
    }

    if (
      !user.adultConfirmedAt &&
      request.path !== '/api/v1/users/confirm-age'
    ) {
      throw new UnauthorizedException('Age confirmation required');
    }

    const { passwordHash, ...result } = user;
    return result;
  }
}
