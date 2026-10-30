import { Module } from '@nestjs/common';
import JwtStrategy from './jwt.strategy';
import UserService from '../user/user.service';

@Module({
  providers: [JwtStrategy, UserService],
  exports: [JwtStrategy],
})
export default class AuthModule {}