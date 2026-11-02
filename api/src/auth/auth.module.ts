import { Module } from '@nestjs/common';
import JwtStrategy from './jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  providers: [JwtStrategy, PrismaService],
  exports: [JwtStrategy],
})
export default class AuthModule {}
