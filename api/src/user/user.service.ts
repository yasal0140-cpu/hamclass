import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import EmailVerificationService from '../email-verification/email-verification.service';

@Injectable()
export default class UserService {
  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private emailVerificationService: EmailVerificationService,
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
  }) {
    if (data.adultConfirmed !== true) {
      throw new BadRequestException(
        'You must confirm that you are at least 18',
      );
    }

    // Check if user already exists
    const email = data.email.trim().toLocaleLowerCase('en-US');
    const username = data.username.trim().toLocaleLowerCase('en-US');
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });

    if (existing) {
      throw new BadRequestException('Email or username already exists');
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

    // Hash password
    const hashedPassword = await this.hashPassword(data.password);

    const user = await this.prisma.user.create({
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
      },
    });

    // Create email verification record
    await this.emailVerificationService.createVerificationRecord(
      user.id,
      user.email,
    );

    // Return user without password
    const { passwordHash, ...result } = user;
    return result;
  }

  async validateUser(password: string, hashedPassword: string) {
    return this.comparePassword(password, hashedPassword);
  }

  private async hashPassword(password: string): Promise<string> {
    const saltRounds =
      this.configService.get<number>('BCRYPT_SALT_ROUNDS') || 10;
    return bcrypt.hash(password, saltRounds);
  }

  private async comparePassword(
    password: string,
    hashedPassword: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }
}
