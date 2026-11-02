import { NotFoundException, BadRequestException } from '@nestjs/common';
import EmailVerificationService from './email-verification.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrismaService = {
  emailVerification: {
    updateMany: jest.fn(),
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  user: {
    update: jest.fn(),
    findUnique: jest.fn(),
  },
  $transaction: jest.fn(),
};

describe('EmailVerificationService', () => {
  let service: EmailVerificationService;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new EmailVerificationService(mockPrismaService as any);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createVerificationRecord', () => {
    it('should create a verification record with token and expiry', async () => {
      mockPrismaService.emailVerification.updateMany.mockResolvedValue({});
      mockPrismaService.emailVerification.create.mockResolvedValue({
        id: 'ev_1',
        userId: 'user_1',
        token: 'test_token',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      const result = await service.createVerificationRecord(
        'user_1',
        'test@example.com',
      );

      expect(result).toBeDefined();
      expect(result.verificationId).toBe('ev_1');
      expect(mockPrismaService.emailVerification.create).toHaveBeenCalledWith({
        data: {
          userId: 'user_1',
          token: expect.any(String),
          expiresAt: expect.any(Date),
        },
      });
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token and mark email as verified', async () => {
      const verification = {
        id: 'ev_1',
        token: 'valid_token',
        used: false,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        userId: 'user_1',
        user: { id: 'user_1', email: 'test@example.com' },
      };
      mockPrismaService.emailVerification.findUnique.mockResolvedValue(
        verification,
      );
      mockPrismaService.$transaction.mockResolvedValue([]);

      const result = await service.verifyToken('valid_token');

      expect(result.message).toBe('Email verified successfully');
      expect(mockPrismaService.emailVerification.update).toHaveBeenCalledWith({
        where: { id: 'ev_1' },
        data: { used: true },
      });
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 'user_1' },
        data: { emailVerified: true },
      });
    });

    it('should throw NotFoundException for invalid token', async () => {
      mockPrismaService.emailVerification.findUnique.mockResolvedValue(null);

      await expect(service.verifyToken('invalid_token')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException for already used token', async () => {
      const verification = {
        id: 'ev_1',
        token: 'used_token',
        used: true,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        userId: 'user_1',
      };
      mockPrismaService.emailVerification.findUnique.mockResolvedValue(
        verification,
      );

      await expect(service.verifyToken('used_token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for expired token', async () => {
      const verification = {
        id: 'ev_1',
        token: 'expired_token',
        used: false,
        expiresAt: new Date(Date.now() - 1000),
        userId: 'user_1',
      };
      mockPrismaService.emailVerification.findUnique.mockResolvedValue(
        verification,
      );

      await expect(service.verifyToken('expired_token')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('resendVerification', () => {
    it('should throw NotFoundException for non-existent user', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.resendVerification('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if email already verified', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user_1',
        emailVerified: true,
      });

      await expect(service.resendVerification('user_1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
