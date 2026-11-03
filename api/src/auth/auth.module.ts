import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import JwtStrategy from './jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { getRequiredJwtSecret } from '../config/jwt-secret';
import { SessionService } from './session.service';

@Module({
  imports: [
    JwtModule.register({
      secret: getRequiredJwtSecret(process.env.JWT_SECRET),
      signOptions: { expiresIn: '7d' },
    }),
  ],
  providers: [JwtStrategy, PrismaService, SessionService],
  exports: [JwtStrategy, SessionService, JwtModule],
})
export default class AuthModule {}
