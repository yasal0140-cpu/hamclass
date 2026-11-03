import { Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
declare const JwtStrategy_base: new (...args: any[]) => Strategy;
export default class JwtStrategy extends JwtStrategy_base {
    private readonly prisma;
    constructor(prisma: PrismaService);
    validate(request: {
        path: string;
        headers?: {
            cookie?: string;
        };
    }, payload: {
        sub: string;
        sid?: string;
    }): Promise<{
        roles: string[];
        sessionId: string;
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
        createdAt: Date;
        updatedAt: Date;
        universityId: string | null;
    }>;
}
export {};
