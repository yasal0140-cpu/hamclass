export declare const SESSION_COOKIE_NAME = "session";
export declare const SESSION_ABSOLUTE_TTL_SECONDS: number;
type HeaderRequest = {
    headers?: {
        cookie?: string;
    };
};
type HeaderResponse = {
    setHeader(name: string, value: string): void;
};
export declare function readSessionCookie(request: HeaderRequest): string | null;
export declare function setSessionCookie(response: HeaderResponse, token: string): void;
export declare function clearSessionCookie(response: HeaderResponse): void;
export {};
