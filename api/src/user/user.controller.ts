import { Controller, Post, Body, Get, Param, UseGuards } from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { AuthGuard } from '../auth/auth.guard';
import { JwtService } from '@nestjs/jwt';

@Controller('api/users')
export default class UserController {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
  ) {}

  @Post('register')
  async register(@Body() dto: CreateUserDto) {
    return this.userService.create({
      name: dto.name,
      email: dto.email,
      username: dto.username,
      university: dto.university,
      major: dto.major,
      biography: dto.biography,
      password: dto.password,
    });
  }

  @Post('login')
  @UseGuards(AuthGuard)
  async login(@Body() dto: LoginDto) {
    const user = await this.userService.findByEmail(dto.email);
    if (!user) {
      return { error: 'Invalid credentials' };
    }

    if (!user.emailVerified) {
      return { error: 'Email not verified. Please check your inbox to verify your account.' };
    }

    const isValid = await this.userService.validateUser(
      dto.password,
      (user as any).passwordHash,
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