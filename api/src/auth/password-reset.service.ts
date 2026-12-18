import {
  BadRequestException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import UserService from '../user/user.service';
import { isStrongPassword, normalizeEmail } from '../user/identity';
import { FixedWindowLimiter } from './fixed-window-limiter';
import { MailService } from '../mail/mail.service';
import { OutboxService } from '../mail/outbox.service';
import { treatEmailAsVerified } from '../config/demo-flags';

const RESET_MESSAGE =
  'If an active account matches that email, password reset instructions will be sent.';
const RESET_TTL_MS = 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class PasswordResetService {
  private readonly limiter = new FixedWindowLimiter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UserService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly outbox?: OutboxService,
  ) {}

  async requestReset(email: string, ipAddress = 'unknown') {
    const normalizedEmail = normalizeEmail(email);
    const identityAllowed = this.limiter.consume(
      `reset:email:${normalizedEmail}`,
      3,
      15 * 60 * 1000,
    );
    const ipAllowed = this.limiter.consume(
      `reset:ip:${ipAddress}`,
      10,
      15 * 60 * 1000,
    );
    if (!identityAllowed || !ipAllowed) return { message: RESET_MESSAGE };

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (
      !user ||
      user.status !== 'active' ||
      user.deletedAt ||
      !treatEmailAsVerified(user.emailVerified)
    ) {
      return { message: RESET_MESSAGE };
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${token}`;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.passwordReset.updateMany({
        where: { userId: user.id, used: false },
        data: { used: true },
      });
      const reset = await transaction.passwordReset.create({
        data: { userId: user.id, tokenHash, expiresAt },
      });
      await this.outbox?.enqueue(
        {
          template: 'password-reset',
          to: user.email,
          userId: user.id,
          data: {
            recipientName: user.name,
            actionUrl: resetUrl,
            token,
            url: resetUrl,
          },
          dedupeKey: `password-reset:${reset.id}`,
        },
        transaction,
      );
    });
    this.outbox?.kick();

    console.log(
      `Password reset instructions for user ${user.id}: sent via ${
        this.outbox ? 'outbox' : this.mail?.transportKind ?? 'dev-outbox'
      }`,
    );
    if (!this.outbox) {
      try {
        await this.mail?.sendNow('password-reset', user.email, {
          recipientName: user.name,
          actionUrl: resetUrl,
          token,
          url: resetUrl,
        });
      } catch (error) {
        console.error('Failed to send the password reset email', error);
      }
    }
    return { message: RESET_MESSAGE };
  }

  async resetPassword(token: string, password: string) {
    if (!isStrongPassword(password)) {
      throw new BadRequestException(
        'Password must be 12 characters with upper, lower, number, and symbol',
      );
    }

    const reset = await this.prisma.passwordReset.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!reset || reset.used) {
      throw new BadRequestException('Password reset token is invalid');
    }
    if (reset.expiresAt <= new Date()) {
      throw new BadRequestException('Password reset token has expired');
    }
    if (
      reset.user.status !== 'active' ||
      reset.user.deletedAt
    ) {
      throw new BadRequestException('Account is not active');
    }

    const passwordHash = await this.users.hashPassword(password);
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordReset.updateMany({
        where: {
          id: reset.id,
          used: false,
          expiresAt: { gt: now },
        },
        data: { used: true },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Password reset token is invalid');
      }

      await transaction.user.update({
        where: { id: reset.userId },
        data: { passwordHash },
      });
      await transaction.session.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    console.log(`Password changed notification for user ${reset.userId}`);
    try {
      if (this.outbox) {
        await this.outbox.enqueue({
          template: 'security-alert',
          to: reset.user.email,
          userId: reset.userId,
          dedupeKey: `password-changed:${reset.id}`,
          data: {
            recipientName: reset.user.name,
            detail:
              'رمز عبور حساب شما با موفقیت تغییر کرد و همه نشست‌های فعال بسته شدند.',
            actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/login`,
            actionLabel: 'ورود دوباره',
          },
        });
        this.outbox.kick();
      } else {
        await this.mail?.sendNow('security-alert', reset.user.email, {
          recipientName: reset.user.name,
          detail:
            'رمز عبور حساب شما با موفقیت تغییر کرد و همه نشست‌های فعال بسته شدند.',
          actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/login`,
          actionLabel: 'ورود دوباره',
        });
      }
    } catch (error) {
      console.error('Failed to enqueue the password changed notice', error);
    }
    return { message: 'Password has been updated. Please sign in again.' };
  }
}
