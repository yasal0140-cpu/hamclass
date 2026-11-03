import { OnModuleDestroy } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
export declare const REDIS_CLIENT = "REDIS_CLIENT";
export declare const COURSE_QUEUE = "COURSE_QUEUE";
export declare const COURSE_WORKER = "COURSE_WORKER";
export declare class RedisInfrastructureService implements OnModuleDestroy {
    private readonly redis;
    private readonly queue;
    private readonly worker;
    private readonly logger;
    constructor(redis: IORedis, queue: Queue, worker: Worker);
    enqueue(name: string, data: Record<string, unknown>): Promise<Job<any, any, string>>;
    getCachedValue(key: string): Promise<string | null>;
    setCachedValue(key: string, value: string, ttlSeconds?: number): Promise<void>;
    tryAcquireLock(key: string, token: string, ttlMilliseconds: number): Promise<boolean>;
    releaseLock(key: string, token: string): Promise<boolean>;
    incrementRateLimit(key: string, windowMilliseconds: number): Promise<number>;
    onModuleDestroy(): Promise<void>;
    private cacheKey;
    private lockKey;
    private rateLimitKey;
    private validateTtl;
}
