"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const user_service_1 = __importDefault(require("./user.service"));
const bcrypt = __importStar(require("bcrypt"));
const argon2 = __importStar(require("argon2"));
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
    let service;
    beforeEach(async () => {
        jest.clearAllMocks();
        mockPrismaService.$transaction.mockImplementation((callback) => callback(mockPrismaService));
        service = new user_service_1.default(mockPrismaService, mockEmailVerificationService);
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
            argon2.hash.mockResolvedValue('$argon2id$hashed_password');
            mockPrismaService.user.create.mockResolvedValue({
                id: 'user_1',
                ...createDto,
                passwordHash: '$argon2id$hashed_password',
                role: 'user',
                emailVerified: false,
            });
            mockEmailVerificationService.createVerificationRecord.mockResolvedValue({});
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
            expect(mockEmailVerificationService.createVerificationRecord).toHaveBeenCalledWith('user_1', 'test@example.com');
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
            await expect(service.create({ ...createDto, adultConfirmed: false })).rejects.toThrow('You must confirm that you are at least 18');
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
            await expect(service.create({ ...createDto, universityId: 'uni-1' })).rejects.toThrow(common_1.BadRequestException);
            expect(mockPrismaService.user.create).not.toHaveBeenCalled();
        });
        it('stores the selected university ID and canonical name', async () => {
            mockPrismaService.user.findFirst.mockResolvedValue(null);
            mockPrismaService.university.findUnique.mockResolvedValue({
                id: 'uni-1',
                name: 'University of Tehran',
                isActive: true,
            });
            argon2.hash.mockResolvedValue('$argon2id$hashed_password');
            mockPrismaService.user.create.mockResolvedValue({
                id: 'user_1',
                email: createDto.email,
                passwordHash: '$argon2id$hashed_password',
            });
            mockEmailVerificationService.createVerificationRecord.mockResolvedValue({});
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
            bcrypt.compare.mockResolvedValue(true);
            const result = await service.validateUser('password123', 'hashed_password');
            expect(result).toBe(true);
            expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed_password');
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
                bcrypt.compare.mockResolvedValue(true);
                argon2.hash.mockResolvedValue('$argon2id$new-hash');
                await expect(service.authenticate(' TESTUSER ', 'StrongPassword123!', '192.0.2.10')).resolves.toEqual(user);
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
            it('uses the same failed-authentication result for unverified or suspended accounts', async () => {
                mockPrismaService.user.findFirst.mockResolvedValue({
                    ...user,
                    emailVerified: false,
                });
                await expect(service.authenticate('test@example.com', 'password', '192.0.2.11')).resolves.toBeNull();
                expect(bcrypt.compare).not.toHaveBeenCalled();
            });
            it('throttles attempts by normalized identity and IP', async () => {
                mockPrismaService.user.findFirst.mockResolvedValue(null);
                for (let attempt = 0; attempt < 5; attempt += 1) {
                    await expect(service.authenticate('missing@example.com', 'wrong', '192.0.2.12')).resolves.toBeNull();
                }
                await expect(service.authenticate('MISSING@example.com', 'wrong', '192.0.2.12')).rejects.toMatchObject({
                    status: common_1.HttpStatus.TOO_MANY_REQUESTS,
                    message: 'Too many login attempts',
                });
                expect(mockPrismaService.user.findFirst).toHaveBeenCalledTimes(5);
            });
            it('throttles distinct identities sharing an IP address', async () => {
                mockPrismaService.user.findFirst.mockResolvedValue(null);
                for (let attempt = 0; attempt < 20; attempt += 1) {
                    await expect(service.authenticate(`missing${attempt}@example.com`, 'wrong', '192.0.2.13')).resolves.toBeNull();
                }
                await expect(service.authenticate('another@example.com', 'wrong', '192.0.2.13')).rejects.toMatchObject({
                    status: common_1.HttpStatus.TOO_MANY_REQUESTS,
                });
                expect(mockPrismaService.user.findFirst).toHaveBeenCalledTimes(20);
            });
        });
        it('should return false when passwords do not match', async () => {
            bcrypt.compare.mockResolvedValue(false);
            const result = await service.validateUser('wrong', 'hashed_password');
            expect(result).toBe(false);
        });
        it('validates Argon2 hashes directly', async () => {
            argon2.verify.mockResolvedValue(true);
            await expect(service.validateUser('password', '$argon2id$hash')).resolves.toBe(true);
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
                await expect(service.confirmAdult('user_1', false)).rejects.toThrow(common_1.BadRequestException);
                expect(mockPrismaService.user.update).not.toHaveBeenCalled();
            });
        });
    });
});
//# sourceMappingURL=user.service.spec.js.map