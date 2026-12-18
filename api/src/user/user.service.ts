import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  HttpException,
  HttpStatus,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';
import EmailVerificationService from '../email-verification/email-verification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  isProtectedUsername,
  isStrongPassword,
  isValidUsername,
  normalizeEmail,
  normalizeUsername,
} from './identity';
import { FixedWindowLimiter } from '../auth/fixed-window-limiter';
import {
  isEmailVerificationRequired,
  treatEmailAsVerified,
} from '../config/demo-flags';

export const REGISTRATION_MESSAGE =
  'If registration can proceed, check your email for next steps.';

@Injectable()
export default class UserService {
  private readonly loginLimiter = new FixedWindowLimiter();

  constructor(
    private prisma: PrismaService,
    private emailVerificationService: EmailVerificationService,
    @Optional() private analytics?: AnalyticsService,
  ) {}

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findByUsername(username: string) {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async confirmAdult(userId: string, adultConfirmed: boolean) {
    if (adultConfirmed !== true) {
      throw new BadRequestException(
        'You must confirm that you are at least 18',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { adultConfirmedAt: user.adultConfirmedAt ?? new Date() },
      select: { id: true, adultConfirmedAt: true },
    });
  }

  async create(data: {
    name: string;
    email: string;
    username: string;
    universityId?: string;
    major?: string;
    biography?: string;
    password: string;
    adultConfirmed: boolean;
    termsAccepted: boolean;
    privacyAccepted: boolean;
  }) {
    if (data.adultConfirmed !== true) {
      throw new BadRequestException(
        'You must confirm that you are at least 18',
      );
    }
    if (!data.termsAccepted || !data.privacyAccepted) {
      throw new BadRequestException('Terms and Privacy acceptance is required');
    }
    if (!isStrongPassword(data.password)) {
      throw new BadRequestException(
        'Password must be 12 characters with upper, lower, number, and symbol',
      );
    }

    const email = normalizeEmail(data.email);
    const username = normalizeUsername(data.username);
    if (!isValidUsername(username) || isProtectedUsername(username)) {
      throw new BadRequestException('Username is unavailable');
    }
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });

    if (existing) {
      return { message: REGISTRATION_MESSAGE };
    }

    let universityName: string | null = null;
    if (data.universityId) {
      const university = await this.prisma.university.findUnique({
        where: { id: data.universityId },
        select: { name: true, isActive: true },
      });
      if (!university || !university.isActive) {
        throw new BadRequestException('Choose an approved university');
      }
      universityName = university.name;
    }

    let hashedPassword: string;
    try {
      hashedPassword = await this.hashPassword(data.password);
    } catch {
      throw new BadRequestException(
        'Password hashing failed. Please try again.',
      );
    }

    const requireVerification = isEmailVerificationRequired();
    let user;
    try {
      user = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.user.create({
          data: {
            id: uuidv4(),
            name: data.name.trim(),
            email,
            username,
            university: universityName,
            universityId: data.universityId,
            major: data.major,
            biography: data.biography,
            adultConfirmedAt: new Date(),
            passwordHash: hashedPassword,
            role: 'user',
            emailVerified: !requireVerification,
          },
        });
        await transaction.consent.createMany({
          data: [
            { userId: created.id, policy: 'terms', version: 'terms-v1' },
            { userId: created.id, policy: 'privacy', version: 'privacy-v1' },
          ],
        });
        const role = await transaction.role.findUnique({
          where: { name: 'user' },
          select: { id: true },
        });
        if (!role) {
          throw new Error('The default user role has not been seeded');
        }
        await transaction.userRole.create({
          data: { userId: created.id, roleId: role.id },
        });
        return created;
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        return { message: REGISTRATION_MESSAGE };
      }
      throw error;
    }

    // Verification is off by default for the course demo. When explicitly
    // enabled, email failure must never break registration.
    if (requireVerification) {
      try {
        await this.emailVerificationService.createVerificationRecord(
          user.id,
          user.email,
        );
      } catch {
        console.log(
          `📧 Email verification link for user ${user.id}: ${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email (delivery failed, logged only)`,
        );
      }
    }

    await this.analytics?.track('signup_started', {
      eventKey: `signup:${user.id}`,
    });
    if (!requireVerification) {
      // The account is usable immediately when verification is disabled, so
      // the funnel records the verification milestone at signup.
      await this.analytics?.track('email_verified', {
        eventKey: `email-verified:${user.id}`,
      });
    }

    return { message: REGISTRATION_MESSAGE };
  }

  async validateUser(password: string, hashedPassword: string) {
    if (hashedPassword.startsWith('$argon2')) {
      return argon2.verify(hashedPassword, password);
    }
    const valid = await bcrypt.compare(password, hashedPassword);
    return valid;
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async authenticate(
    identifier: string,
    password: string,
    ipAddress = 'unknown',
  ) {
    const normalizedEmail = normalizeEmail(identifier);
    const normalizedUsername = normalizeUsername(identifier);
    const identityAllowed = this.loginLimiter.consume(
      `login:identity:${normalizedEmail}:${normalizedUsername}`,
      5,
      15 * 60 * 1000,
    );
    const ipAllowed = this.loginLimiter.consume(
      `login:ip:${ipAddress}`,
      20,
      15 * 60 * 1000,
    );
    if (!identityAllowed || !ipAllowed) {
      throw new HttpException(
        'Too many login attempts',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const normalized = normalizeEmail(identifier);
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalized },
          { username: normalizedUsername },
        ],
      },
      include: { userRoles: { include: { role: true } } },
    });
    if (
      !user ||
      !user.passwordHash ||
      user.deletedAt ||
      !(await this.validateUser(password, user.passwordHash))
    ) {
      return null;
    }

    // Only after the password is verified do we reveal account state, so
    // unknown identifiers and wrong passwords keep the generic 401 response.
    if (user.status !== 'active') {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Account is suspended',
        error: 'Forbidden',
        code: 'ACCOUNT_SUSPENDED',
      });
    }
    if (!treatEmailAsVerified(user.emailVerified)) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Email not verified',
        error: 'Forbidden',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }

    if (!user.passwordHash.startsWith('$argon2')) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await this.hashPassword(password) },
      });
    }
    this.loginLimiter.clear(
      `login:identity:${normalizedEmail}:${normalizedUsername}`,
    );
    return user;
  }
}
