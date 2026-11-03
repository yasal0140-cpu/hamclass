type RequestLike = {
    method?: string;
    headers: {
        cookie?: string;
        origin?: string;
    };
};
type ResponseLike = {
    status(code: number): ResponseLike;
    json(body: unknown): void;
};
export declare class OriginValidationMiddleware {
    use(request: RequestLike, response: ResponseLike, next: () => void): void;
}
export {};
