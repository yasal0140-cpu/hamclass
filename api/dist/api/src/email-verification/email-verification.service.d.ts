import { PrismaService } from '../prisma/prisma.service';
export default class EmailVerificationService {
    private prisma;
    private readonly limiter;
    constructor(prisma: PrismaService);
    createVerificationRecord(userId: string, email: string): Promise<{
        verificationId: string;
        expiresAt: Date;
    }>;
    verifyToken(token: string): Promise<{
        message: string;
    }>;
    requestResend(email: string, ipAddress?: string): Promise<{
        message: string;
    }>;
}
