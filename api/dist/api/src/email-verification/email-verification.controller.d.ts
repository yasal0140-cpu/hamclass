import EmailVerificationService from './email-verification.service';
declare class ResendVerificationDto {
    email: string;
}
export default class EmailVerificationController {
    private emailVerificationService;
    constructor(emailVerificationService: EmailVerificationService);
    verify(token: string): Promise<{
        message: string;
    }>;
    resend(dto: ResendVerificationDto, request: {
        ip?: string;
    }): Promise<{
        message: string;
    }>;
}
export {};
