import { BadRequestException } from '@nestjs/common';
import UserService from './user.service';
import { PrismaService } from '../prisma/prisma.service';
import EmailVerificationService from '../email-verification/email-verification.service';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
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
  $transaction: jest.fn(),
};

const mockEmailVerificationService = {
  createVerificationRecord: jest.fn(),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultValue?: any) => defaultValue),
};

describe('UserService', () => {
  let service: UserService;

  beforeEach(async () => {
    jest.clearAllMocks();

    service = new UserService(
      mockPrismaService as any,
      mockConfigService as any,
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
      password: 'password123',
      adultConfirmed: true,
    };

    it('should create a user with hashed password', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user_1',
        ...createDto,
        passwordHash: 'hashed_password',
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
          passwordHash: 'hashed_password',
          role: 'user',
        },
      });
      expect(
        mockEmailVerificationService.createVerificationRecord,
      ).toHaveBeenCalledWith('user_1', 'test@example.com');
    });

    it('should throw BadRequestException if email already exists', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: 'existing',
        email: 'test@example.com',
      });
      await expect(service.create(createDto)).rejects.toThrow(
        BadRequestException,
      );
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
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user_1',
        email: createDto.email,
        passwordHash: 'hashed_password',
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

    it('should return false when passwords do not match', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateUser('wrong', 'hashed_password');
      expect(result).toBe(false);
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
