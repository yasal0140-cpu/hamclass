import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_ABSOLUTE_TTL_SECONDS } from './session-cookie';

const IDLE_TTL_MS = 30 * 60 * 1000;
const ABSOLUTE_TTL_MS = SESSION_ABSOLUTE_TTL_SECONDS * 1000;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async createSession(user: { id: string; email: string }, previousToken?: string | null) {
    const now = new Date();
    const id = uuidv4();
    const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_TTL_MS);
    const token = this.jwt.sign(
      { sub: user.id, email: user.email, sid: id },
      { expiresIn: SESSION_ABSOLUTE_TTL_SECONDS },
    );
    const expiresAt = new Date(
      Math.min(now.getTime() + IDLE_TTL_MS, absoluteExpiresAt.getTime()),
    );

    await this.prisma.$transaction(async (transaction) => {
      if (previousToken) {
        await transaction.session.updateMany({
          where: {
            tokenHash: hashToken(previousToken),
            revokedAt: null,
          },
          data: { revokedAt: now },
        });
      }

      await transaction.session.create({
        data: {
          id,
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt,
          absoluteExpiresAt,
          lastActivityAt: now,
          // A fresh login counts as a recent password confirmation.
          reauthenticatedAt: now,
        },
      });
    });

    return { token, sessionId: id };
  }

  async markReauthenticated(userId: string, sessionId: string) {
    const now = new Date();
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { reauthenticatedAt: now },
    });
    if (result.count !== 1) {
      throw new Error('Session is no longer active');
    }
    return now;
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllSessions(userId: string) {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
