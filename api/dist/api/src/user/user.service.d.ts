import { PrismaService } from '../prisma/prisma.service';
import EmailVerificationService from '../email-verification/email-verification.service';
export declare const REGISTRATION_MESSAGE = "If registration can proceed, check your email for next steps.";
export default class UserService {
    private prisma;
    private emailVerificationService;
    private readonly loginLimiter;
    constructor(prisma: PrismaService, emailVerificationService: EmailVerificationService);
    findByEmail(email: string): Promise<{
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    } | null>;
    findByUsername(username: string): Promise<{
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    } | null>;
    findById(id: string): Promise<{
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    } | null>;
    confirmAdult(userId: string, adultConfirmed: boolean): Promise<{
        id: string;
        adultConfirmedAt: Date | null;
    }>;
    create(data: {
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
    }): Promise<{
        message: string;
    }>;
    validateUser(password: string, hashedPassword: string): Promise<boolean>;
    hashPassword(password: string): Promise<string>;
    authenticate(identifier: string, password: string, ipAddress?: string): Promise<({
        userRoles: ({
            role: {
                id: string;
                name: string;
                createdAt: Date;
            };
        } & {
            id: string;
            createdAt: Date;
            userId: string;
            roleId: string;
        })[];
    } & {
        id: string;
        university: string | null;
        role: string;
        email: string;
        username: string;
        name: string | null;
        major: string | null;
        biography: string | null;
        photo: string | null;
        emailVerified: boolean;
        adultConfirmedAt: Date | null;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        passwordHash: string | null;
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    }) | null>;
}
