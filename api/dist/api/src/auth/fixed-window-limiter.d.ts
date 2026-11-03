export declare class FixedWindowLimiter {
    private readonly entries;
    consume(key: string, limit: number, windowMs: number, now?: number): boolean;
    clear(key: string): void;
}
