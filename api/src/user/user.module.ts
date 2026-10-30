import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import UserController from './user.controller';
import UserService from './user.service';
import PrismaService from '../prisma/prisma.service';
import JwtStrategy from '../auth/jwt.strategy';

@Module({
  controllers: [UserController],
  providers: [UserService, PrismaService, JwtStrategy],
  exports: [UserService],
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'default-jwt-secret',
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '1d' },
    }),
  ],
})
export default class UserModule {}