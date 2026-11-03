export declare class CreateUserDto {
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
}
export declare class ConfirmAdultDto {
    adultConfirmed: boolean;
}
export declare class PasswordResetRequestDto {
    email: string;
}
export declare class PasswordResetConfirmDto {
    token: string;
    password: string;
}
export declare class AccountConfirmationDto {
    password: string;
}
