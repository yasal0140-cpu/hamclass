import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Request,
  UnauthorizedException,
  Res,
  ParseUUIDPipe,
} from '@nestjs/common';
import UserService from './user.service';
import { ConfirmAdultDto, CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import {
  PasswordResetConfirmDto,
  PasswordResetRequestDto,
} from './dto/create-user.dto';
import { AuthGuard } from '../auth/auth.guard';
import { getSafeReturnTo } from '../auth/safe-return-to';
import { SessionService } from '../auth/session.service';
import { PasswordResetService } from '../auth/password-reset.service';
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from '../auth/session-cookie';
import { AccountRequestDto } from './dto/account-request.dto';
import { UserAccountService } from './user-account.service';
import { ReauthenticateDto } from './dto/reauthenticate.dto';
import { AuditService } from '../audit/audit.service';
import { RateLimit } from '../security/rate-limit.decorator';

@Controller('users')
export default class UserController {
  constructor(
    private userService: UserService,
    private sessions: SessionService,
    private passwordResets: PasswordResetService,
    private accounts: UserAccountService,
    private audit: AuditService,
  ) {}

  @Post('register')
  @RateLimit({ name: 'auth:register', limit: 30, windowMs: 60 * 60_000 })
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
  async login(
    @Body() dto: LoginDto,
    @Request() request: { ip?: string; headers?: { cookie?: string } },
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): void },
  ) {
    const user = await this.userService.authenticate(
      dto.identifier || dto.email || '',
      dto.password,
      request.ip || 'unknown',
    );
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const session = await this.sessions.createSession(
      { id: user.id, email: user.email },
      readSessionCookie(request),
    );
    setSessionCookie(response, session.token);
    await this.audit.record({
      actorId: user.id,
      action: 'auth.login',
      targetType: 'session',
      targetId: session.sessionId,
      details: JSON.stringify({ ip: request.ip || 'unknown' }),
    });

    return {
      user: { id: user.id, email: user.email, username: user.username },
      returnTo: getSafeReturnTo(
        dto.returnTo,
        process.env.FRONTEND_URL || 'http://localhost:3000',
      ),
    };
  }

  @Post('reauthenticate')
  @UseGuards(AuthGuard)
  async reauthenticate(
    @Body() dto: ReauthenticateDto,
    @Request() request: { user: { id: string; sessionId: string } },
  ) {
    const user = await this.userService.findById(request.user.id);
    if (
      !user?.passwordHash ||
      !(await this.userService.validateUser(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Password confirmation failed');
    }
    const reauthenticatedAt = await this.sessions.markReauthenticated(
      request.user.id,
      request.user.sessionId,
    );
    await this.audit.record({
      actorId: request.user.id,
      action: 'auth.reauthenticate',
      targetType: 'session',
      targetId: request.user.sessionId,
    });
    return { reauthenticatedAt };
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  async logout(
    @Request() request: { user: { id: string; sessionId: string } },
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): void },
  ) {
    await this.sessions.revokeSession(request.user.id, request.user.sessionId);
    clearSessionCookie(response);
    return { message: 'Signed out' };
  }

  @Post('logout-all')
  @UseGuards(AuthGuard)
  async logoutAll(
    @Request() request: { user: { id: string } },
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): void },
  ) {
    await this.sessions.revokeAllSessions(request.user.id);
    clearSessionCookie(response);
    return { message: 'Signed out on all devices' };
  }

  @Post('password-reset')
  @RateLimit({ name: 'auth:password-reset', limit: 30, windowMs: 60 * 60_000 })
  async requestPasswordReset(
    @Body() dto: PasswordResetRequestDto,
    @Request() request: { ip?: string },
  ) {
    return this.passwordResets.requestReset(dto.email, request.ip || 'unknown');
  }

  @Post('password-reset/confirm')
  @RateLimit({
    name: 'auth:password-reset-confirm',
    limit: 60,
    windowMs: 60 * 60_000,
  })
  async confirmPasswordReset(@Body() dto: PasswordResetConfirmDto) {
    return this.passwordResets.resetPassword(dto.token, dto.password);
  }

  @Post('me/export')
  @UseGuards(AuthGuard)
  async exportAccount(
    @Body() dto: AccountRequestDto,
    @Request() request: { user: { id: string } },
  ) {
    return this.accounts.exportAccount(request.user.id, dto.password);
  }

  @Post('me/delete')
  @UseGuards(AuthGuard)
  async deleteAccount(
    @Body() dto: AccountRequestDto,
    @Request() request: { user: { id: string } },
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): void },
  ) {
    const result = await this.accounts.requestDeletion(
      request.user.id,
      dto.password,
    );
    clearSessionCookie(response);
    return result;
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() request: any,
  ) {
    return this.accounts.findUser(id, request.user.id, request.user.roles);
  }
}
