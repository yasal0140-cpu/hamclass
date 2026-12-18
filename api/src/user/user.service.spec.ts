import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
} from '@nestjs/common';
import UserService from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import EmailVerificationService from '../email-verification/email-verification.service';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
}));
jest.mock('argon2', () => ({
  argon2id: 2,
  hash: jest.fn(),
  verify: jest.fn(),
}));

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  university: { findUnique: jest.fn() },
  emailVerification: {
    updateMany: jest.fn(),
    create: jest.fn(),
  },
  consent: { createMany: jest.fn() },
  role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-user' }) },
  userRole: { create: jest.fn() },
  $transaction: jest.fn(),
};

const mockEmailVerificationService = {
  createVerificationRecord: jest.fn(),
};

describe('UserService', () => {
  let service: UserService;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockPrismaService.$transaction.mockImplementation(
      (callback: (transaction: typeof mockPrismaService) => unknown) =>
        callback(mockPrismaService),
    );
    service = new UserService(
      mockPrismaService as any,
      mockEmailVerificationService as any,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const createDto = {
      name: 'Test User',
      email: 'test@example.com',
      username: 'testuser',
      password: 'StrongPassword123!',
      adultConfirmed: true,
      termsAccepted: true,
      privacyAccepted: true,
    };

    it('should create a user with hashed password', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$hashed_password');
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user_1',
        ...createDto,
        passwordHash: '$argon2id$hashed_password',
        role: 'user',
        emailVerified: false,
      });
      mockEmailVerificationService.createVerificationRecord.mockResolvedValue(
        {},
      );

      const result = await service.create(createDto);

      expect(result).toBeDefined();
      expect(mockPrismaService.user.create).toHaveBeenCalledWith({
        data: {
          id: expect.any(String),
          name: 'Test User',
          email: 'test@example.com',
          username: 'testuser',
          university: null,
          universityId: undefined,
          major: undefined,
          biography: undefined,
          adultConfirmedAt: expect.any(Date),
          passwordHash: '$argon2id$hashed_password',
          role: 'user',
          emailVerified: true,
        },
      });
      expect(mockPrismaService.consent.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 'user_1', policy: 'terms', version: 'terms-v1' },
          { userId: 'user_1', policy: 'privacy', version: 'privacy-v1' },
        ],
      });
      expect(mockPrismaService.userRole.create).toHaveBeenCalledWith({
        data: { userId: 'user_1', roleId: 'role-user' },
      });
      expect(
        mockEmailVerificationService.createVerificationRecord,
      ).not.toHaveBeenCalled();
    });

    it('returns the same response when an email or username already exists', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'existing',
        email: 'test@example.com',
      });
      await expect(service.create(createDto)).resolves.toEqual({
        message: expect.any(String),
      });
    });

    it('requires explicit adult confirmation before creating an account', async () => {
      await expect(
        service.create({ ...createDto, adultConfirmed: false }),
      ).rejects.toThrow('You must confirm that you are at least 18');
      expect(mockPrismaService.user.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.user.create).not.toHaveBeenCalled();
    });

    it('requires an active university ID when one is supplied', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni-1',
        name: 'University of Tehran',
        isActive: false,
      });

      await expect(
        service.create({ ...createDto, universityId: 'uni-1' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.user.create).not.toHaveBeenCalled();
    });

    it('stores the selected university ID and canonical name', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.university.findUnique.mockResolvedValue({
        id: 'uni-1',
        name: 'University of Tehran',
        isActive: true,
      });
      (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$hashed_password');
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user_1',
        email: createDto.email,
        passwordHash: '$argon2id$hashed_password',
      });
      mockEmailVerificationService.createVerificationRecord.mockResolvedValue(
        {},
      );

      await service.create({ ...createDto, universityId: 'uni-1' });

      expect(mockPrismaService.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          university: 'University of Tehran',
          universityId: 'uni-1',
        }),
      });
    });

    it('still registers when email verification delivery fails', async () => {
      const previous = process.env.REQUIRE_EMAIL_VERIFICATION;
      process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
      try {
        mockPrismaService.user.findFirst.mockResolvedValue(null);
        (argon2.hash as jest.Mock).mockResolvedValue(
          '$argon2id$hashed_password',
        );
        mockPrismaService.user.create.mockResolvedValue({
          id: 'user_1',
          ...createDto,
          passwordHash: '$argon2id$hashed_password',
          role: 'user',
          emailVerified: false,
        });
        mockEmailVerificationService.createVerificationRecord.mockRejectedValue(
          new Error('SMTP down'),
        );

        const result = await service.create(createDto);

        expect(result).toEqual({ message: expect.any(String) });
        expect(mockPrismaService.user.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ emailVerified: false }),
        });
        expect(
          mockEmailVerificationService.createVerificationRecord,
        ).toHaveBeenCalledWith('user_1', 'test@example.com');
        // Email failure is logged, not thrown; registration still succeeds.
      } finally {
        if (previous === undefined) {
          delete process.env.REQUIRE_EMAIL_VERIFICATION;
        } else {
          process.env.REQUIRE_EMAIL_VERIFICATION = previous;
        }
      }
    });

    it('fails with a clear error when password hashing fails', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      (argon2.hash as jest.Mock).mockRejectedValue(new Error('argon2 failed'));

      await expect(service.create(createDto)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.user.create).not.toHaveBeenCalled();
    });
  });

  describe('validateUser', () => {
    it('should return true when passwords match', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateUser(
        'password123',
        'hashed_password',
      );
      expect(result).toBe(true);
      expect(bcrypt.compare).toHaveBeenCalledWith(
        'password123',
        'hashed_password',
      );
    });

    describe('authenticate', () => {
      const user = {
        id: 'user_1',
        email: 'test@example.com',
        username: 'testuser',
        passwordHash: '$2b$legacy-hash',
        status: 'active',
        deletedAt: null,
        emailVerified: true,
      };

      it('authenticates by identity and rehashes a valid legacy bcrypt password', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue(user);
        (bcrypt.compare as jest.Mock).mockResolvedValue(true);
        (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$new-hash');

        await expect(
          service.authenticate(' TESTUSER ', 'StrongPassword123!', '192.0.2.10'),
        ).resolves.toEqual(user);

        expect(mockPrismaService.user.findFirst).toHaveBeenCalledWith({
          where: {
            OR: [
              { email: 'testuser' },
              { username: 'testuser' },
            ],
          },
          include: { userRoles: { include: { role: true } } },
        });
        expect(mockPrismaService.user.update).toHaveBeenCalledWith({
          where: { id: 'user_1' },
          data: { passwordHash: '$argon2id$new-hash' },
        });
      });

      it('accepts an unverified account when verification is off (default)', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue({
          ...user,
          emailVerified: false,
        });
        (bcrypt.compare as jest.Mock).mockResolvedValue(true);
        (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$new-hash');

        await expect(
          service.authenticate(
            'test@example.com',
            'StrongPassword123!',
            '192.0.2.11',
          ),
        ).resolves.toMatchObject({ id: 'user_1', emailVerified: false });
        expect(mockPrismaService.user.update).toHaveBeenCalledWith({
          where: { id: 'user_1' },
          data: { passwordHash: '$argon2id$new-hash' },
        });
      });

      it('returns a distinct unverified response only after a valid password', async () => {
        const previous = process.env.REQUIRE_EMAIL_VERIFICATION;
        process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
        try {
          mockPrismaService.user.findFirst.mockResolvedValue({
            ...user,
            emailVerified: false,
          });
          (bcrypt.compare as jest.Mock).mockResolvedValue(true);

          await expect(
            service.authenticate(
              'test@example.com',
              'StrongPassword123!',
              '192.0.2.11',
            ),
          ).rejects.toMatchObject({
            status: HttpStatus.FORBIDDEN,
            response: {
              code: 'EMAIL_NOT_VERIFIED',
              message: 'Email not verified',
              email: 'test@example.com',
            },
          });
        } finally {
          if (previous === undefined) {
            delete process.env.REQUIRE_EMAIL_VERIFICATION;
          } else {
            process.env.REQUIRE_EMAIL_VERIFICATION = previous;
          }
        }
      });

      it('keeps the generic failure for an unverified account with a wrong password', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue({
          ...user,
          emailVerified: false,
        });
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);

        await expect(
          service.authenticate('test@example.com', 'wrong', '192.0.2.11'),
        ).resolves.toBeNull();
      });

      it('returns a distinct suspended response only after a valid password', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue({
          ...user,
          status: 'suspended',
        });
        (bcrypt.compare as jest.Mock).mockResolvedValue(true);

        const request = service.authenticate(
          'test@example.com',
          'StrongPassword123!',
          '192.0.2.14',
        );
        await expect(request).rejects.toBeInstanceOf(ForbiddenException);
        await expect(request).rejects.toMatchObject({
          status: HttpStatus.FORBIDDEN,
          response: {
            code: 'ACCOUNT_SUSPENDED',
            message: 'Account is suspended',
          },
        });
      });

      it('does not reveal account state for an unknown identifier', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue(null);

        await expect(
          service.authenticate('missing@example.com', 'wrong', '192.0.2.15'),
        ).resolves.toBeNull();
        expect(bcrypt.compare).not.toHaveBeenCalled();
      });

      it('throttles attempts by normalized identity and IP', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue(null);

        for (let attempt = 0; attempt < 5; attempt += 1) {
          await expect(
            service.authenticate('missing@example.com', 'wrong', '192.0.2.12'),
          ).resolves.toBeNull();
        }

        await expect(
          service.authenticate('MISSING@example.com', 'wrong', '192.0.2.12'),
        ).rejects.toMatchObject({
          status: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many login attempts',
        });
        expect(mockPrismaService.user.findFirst).toHaveBeenCalledTimes(5);
      });

      it('throttles distinct identities sharing an IP address', async () => {
        mockPrismaService.user.findFirst.mockResolvedValue(null);

        for (let attempt = 0; attempt < 20; attempt += 1) {
          await expect(
            service.authenticate(
              `missing${attempt}@example.com`,
              'wrong',
              '192.0.2.13',
            ),
          ).resolves.toBeNull();
        }

        await expect(
          service.authenticate('another@example.com', 'wrong', '192.0.2.13'),
        ).rejects.toMatchObject({
          status: HttpStatus.TOO_MANY_REQUESTS,
        });
        expect(mockPrismaService.user.findFirst).toHaveBeenCalledTimes(20);
      });
    });

    it('should return false when passwords do not match', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateUser('wrong', 'hashed_password');
      expect(result).toBe(false);
    });

    it('validates Argon2 hashes directly', async () => {
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      await expect(
        service.validateUser('password', '$argon2id$hash'),
      ).resolves.toBe(true);
      expect(argon2.verify).toHaveBeenCalledWith('$argon2id$hash', 'password');
    });

    describe('confirmAdult', () => {
      it('records an adult confirmation for an existing user', async () => {
        mockPrismaService.user.findUnique.mockResolvedValue({
          id: 'user_1',
          adultConfirmedAt: null,
        });
        mockPrismaService.user.update.mockResolvedValue({
          id: 'user_1',
          adultConfirmedAt: new Date(),
        });

        await service.confirmAdult('user_1', true);

        expect(mockPrismaService.user.update).toHaveBeenCalledWith({
          where: { id: 'user_1' },
          data: { adultConfirmedAt: expect.any(Date) },
          select: { id: true, adultConfirmedAt: true },
        });
      });

      it('does not record a rejected age confirmation', async () => {
        await expect(service.confirmAdult('user_1', false)).rejects.toThrow(
          BadRequestException,
        );
        expect(mockPrismaService.user.update).not.toHaveBeenCalled();
      });
    });
  });
});
