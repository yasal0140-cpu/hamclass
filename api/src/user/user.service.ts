import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { EmailVerificationService } from '../email-verification/email-verification.service';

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

  async create(data: {
    name: string;
    email: string;
    username: string;
    university?: string;
    major?: string;
    biography?: string;
    password: string;
  }) {
    // Check if user already exists
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: data.email }, { username: data.username }] },
    });

    if (existing) {
      throw new BadRequestException('Email or username already exists');
    }

    // Hash password
    const hashedPassword = await this.hashPassword(data.password);

    const user = await this.prisma.user.create({
      data: {
        id: uuidv4(),
        name: data.name,
        email: data.email,
        username: data.username,
        university: data.university || 'University of Tehran',
        major: data.major,
        biography: data.biography,
        passwordHash: hashedPassword,
        role: 'user',
      },
    });

    // Create email verification record
    await this.emailVerificationService.createVerificationRecord(user.id, user.email);

    // Return user without password
    const { passwordHash, ...result } = user;
    return result;
  }

  async validateUser(password: string, hashedPassword: string) {
    return this.comparePassword(password, hashedPassword);
  }

  private async hashPassword(password: string): Promise<string> {
    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS') || 10;
    return bcrypt.hash(password, saltRounds);
  }

  private async comparePassword(
    password: string,
    hashedPassword: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }
}