import { PrismaService } from '../prisma/prisma.service';
import UserService from '../user/user.service';
export declare class PasswordResetService {
    private readonly prisma;
    private readonly users;
    private readonly limiter;
    constructor(prisma: PrismaService, users: UserService);
    requestReset(email: string, ipAddress?: string): Promise<{
        message: string;
    }>;
    resetPassword(token: string, password: string): Promise<{
        message: string;
    }>;
}
