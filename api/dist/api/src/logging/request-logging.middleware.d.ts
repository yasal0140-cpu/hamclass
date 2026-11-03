import { NestMiddleware } from '@nestjs/common';
interface RequestForLogging {
    baseUrl: string;
    route?: {
        path: string | string[];
    };
}
interface ResponseForLogging {
    setHeader(name: string, value: string): void;
    on(event: 'finish', listener: () => void): void;
    statusCode: number;
}
export declare class RequestLoggingMiddleware implements NestMiddleware {
    private readonly logger;
    use(request: RequestForLogging, response: ResponseForLogging, next: () => void): void;
}
export {};
