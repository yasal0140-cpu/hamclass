import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { FixedWindowLimiter } from '../auth/fixed-window-limiter';
import { normalizeEmail } from '../user/identity';

/**
 * Development-only "mail outbox": appends one JSON line per outgoing email to
 * `api/.dev-outbox.log`. This replaces SMTP in local development (no mail
 * server is required) and lets smoke tests read verification links. The file
 * is git-ignored.
 */
export function appendDevOutbox(message: Record<string, unknown>) {
  try {
    // Resolve from this file (src/email-verification -> api/): __dirname is
    // api/src/email-verification, so two levels up is the api package root.
    const apiRoot = path.resolve(__dirname, '..', '..');
    const file = path.join(apiRoot, '.dev-outbox.log');
    fs.appendFileSync(file, `${JSON.stringify(message)}\n`, 'utf8');
  } catch {
    // The outbox is best-effort in development only.
  }
}

const RESEND_MESSAGE =
  'If the account can be verified, a verification email will be sent.';
const RATE_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export default class EmailVerificationService {
  private readonly limiter = new FixedWindowLimiter();

  constructor(private prisma: PrismaService) {}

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

    // In a production environment, send the email via an SMTP provider.
    // For development, the verification URL is logged and also appended to the
    // local dev outbox (api/.dev-outbox.log) so scripts and smoke tests can
    // pick it up without a mail server.
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email?token=${token}`;
    console.log(`📧 Email verification for ${email}: ${verificationUrl}`);
    appendDevOutbox({
      kind: 'email-verification',
      to: email,
      url: verificationUrl,
      token,
    });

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
