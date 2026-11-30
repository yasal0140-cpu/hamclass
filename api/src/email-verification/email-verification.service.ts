import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';
import { FixedWindowLimiter } from '../auth/fixed-window-limiter';
import { normalizeEmail } from '../user/identity';
import { MailService } from '../mail/mail.service';
import { OutboxService } from '../mail/outbox.service';
import { AnalyticsService } from '../analytics/analytics.service';

const RESEND_MESSAGE =
  'If the account can be verified, a verification email will be sent.';
const RATE_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export default class EmailVerificationService {
  private readonly limiter = new FixedWindowLimiter();

  constructor(
    private prisma: PrismaService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly outbox?: OutboxService,
    @Optional() private readonly analytics?: AnalyticsService,
  ) {}

  async createVerificationRecord(userId: string, email: string) {
    // Invalidate any existing unused verification tokens for this user
    await this.prisma.emailVerification.updateMany({
      where: { userId, used: false },
      data: { used: true },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const verification = await this.prisma.emailVerification.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });

    // Console transport writes to api/.dev-outbox.log in development so the
    // smoke script can follow the link without a mail server. SMTP is selected
    // with MAIL_TRANSPORT=smtp (see docs/email-setup.md).
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email?token=${token}`;
    const data = {
      actionUrl: verificationUrl,
      token,
      url: verificationUrl,
    };
    try {
      if (this.outbox) {
        await this.outbox.enqueue({
          template: 'email-verification',
          to: email,
          userId,
          data,
          dedupeKey: `email-verification:${verification.id}`,
        });
        this.outbox.kick();
      } else {
        // Unit-test/direct-construction fallback (the module always wires the
        // outbox in the real app).
        await this.mail?.sendNow('email-verification', email, data);
      }
    } catch (error) {
      // Email delivery must never break registration; the outbox retries
      // committed messages.
      console.error('Failed to enqueue the verification email', error);
    }

    return { verificationId: verification.id, expiresAt };
  }

  async verifyToken(token: string) {
    const verification = await this.prisma.emailVerification.findUnique({
      where: {
        tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      },
      include: { user: true },
    });

    if (!verification) {
      throw new NotFoundException('Invalid verification token');
    }

    if (verification.used) {
      throw new BadRequestException('Verification token already used');
    }

    if (verification.expiresAt < new Date()) {
      throw new BadRequestException('Verification token expired');
    }

    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.emailVerification.updateMany({
        where: {
          id: verification.id,
          used: false,
          expiresAt: { gt: new Date() },
        },
        data: { used: true },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Verification token is no longer valid');
      }
      await transaction.user.update({
        where: { id: verification.userId },
        data: { emailVerified: true },
      });
    });

    await this.analytics?.track('email_verified', {
      eventKey: `email-verified:${verification.userId}`,
    });

    return { message: 'Email verified successfully' };
  }

  async requestResend(email: string, ipAddress = 'unknown') {
    const normalizedEmail = normalizeEmail(email);
    const allowed =
      this.limiter.consume(`email:${normalizedEmail}`, 3, RATE_WINDOW_MS) &&
      this.limiter.consume(`ip:${ipAddress}`, 10, RATE_WINDOW_MS);
    if (!allowed) return { message: RESEND_MESSAGE };

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (user && !user.emailVerified && user.status === 'active') {
      await this.createVerificationRecord(user.id, user.email);
    }
    return { message: RESEND_MESSAGE };
  }
}
