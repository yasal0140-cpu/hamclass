import UserService from './user.service';
import { ConfirmAdultDto, CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { PasswordResetConfirmDto, PasswordResetRequestDto } from './dto/create-user.dto';
import { SessionService } from '../auth/session.service';
import { PasswordResetService } from '../auth/password-reset.service';
export default class UserController {
    private userService;
    private sessions;
    private passwordResets;
    constructor(userService: UserService, sessions: SessionService, passwordResets: PasswordResetService);
    register(dto: CreateUserDto): Promise<{
        message: string;
    }>;
    confirmAdult(dto: ConfirmAdultDto, request: any): Promise<{
        id: string;
        adultConfirmedAt: Date | null;
    }>;
    login(dto: LoginDto, request: {
        ip?: string;
        headers?: {
            cookie?: string;
        };
    }, response: {
        setHeader(name: string, value: string): void;
    }): Promise<{
        user: {
            id: string;
            email: string;
            username: string;
        };
        returnTo: string | null;
    }>;
    logout(request: {
        user: {
            id: string;
            sessionId: string;
        };
    }, response: {
        setHeader(name: string, value: string): void;
    }): Promise<{
        message: string;
    }>;
    logoutAll(request: {
        user: {
            id: string;
        };
    }, response: {
        setHeader(name: string, value: string): void;
    }): Promise<{
        message: string;
    }>;
    requestPasswordReset(dto: PasswordResetRequestDto, request: {
        ip?: string;
    }): Promise<{
        message: string;
    }>;
    confirmPasswordReset(dto: PasswordResetConfirmDto): Promise<{
        message: string;
    }>;
    findOne(id: string): Promise<{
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
}
