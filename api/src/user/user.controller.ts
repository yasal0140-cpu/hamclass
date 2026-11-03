import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import UserService from './user.service';
import { ConfirmAdultDto, CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { AuthGuard } from '../auth/auth.guard';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

@Controller('users')
export default class UserController {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  @Post('register')
  async register(@Body() dto: CreateUserDto) {
    return this.userService.create({
      name: dto.name,
      email: dto.email,
      username: dto.username,
      universityId: dto.universityId,
      major: dto.major,
      biography: dto.biography,
      password: dto.password,
      adultConfirmed: dto.adultConfirmed,
      termsAccepted: dto.termsAccepted,
      privacyAccepted: dto.privacyAccepted,
    });
  }

  @Post('confirm-age')
  @UseGuards(AuthGuard)
  async confirmAdult(@Body() dto: ConfirmAdultDto, @Request() request: any) {
    return this.userService.confirmAdult(request.user.id, dto.adultConfirmed);
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      return { error: 'Invalid credentials' };
    }

    if (!user.emailVerified) {
      return {
        error:
          'Email not verified. Please check your inbox to verify your account.',
      };
    }
    if (!user.passwordHash) {
      return { error: 'Invalid credentials' };
    }

    const isValid = await this.userService.validateUser(
      dto.password,
      user.passwordHash,
    );

    if (!isValid) {
      return { error: 'Invalid credentials' };
    }

    const payload = { sub: user.id, email: user.email };
    const accessToken = this.jwtService.sign(payload);

    return {
      user: { id: user.id, email: user.email, username: user.username },
      accessToken,
    };
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(@Param('id') id: string) {
    return this.userService.findById(id);
  }
}
