import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';

const queueName = 'course-jobs';
const releaseLockScript =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
const incrementWindowScript =
  "local count = redis.call('incr', KEYS[1]); if count == 1 then redis.call('pexpire', KEYS[1], ARGV[1]); end; return count";
export const REDIS_CLIENT = 'REDIS_CLIENT';
export const COURSE_QUEUE = 'COURSE_QUEUE';
export const COURSE_WORKER = 'COURSE_WORKER';

@Injectable()
export class RedisInfrastructureService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisInfrastructureService.name);

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: IORedis,
    @Inject(COURSE_QUEUE) private readonly queue: Queue,
    @Inject(COURSE_WORKER) private readonly worker: Worker,
  ) {
    this.worker.on('error', (error) =>
      this.logger.error('Redis job worker error', error.stack),
    );
    this.worker.on('failed', (job, error) =>
      this.logger.error(
        `Redis job ${job?.id ?? 'unknown'} failed`,
        error.stack,
      ),
    );
  }

  enqueue(name: string, data: Record<string, unknown>) {
    return this.queue.add(name, data, {
      removeOnComplete: 100,
      removeOnFail: 100,
    });
  }

  getCachedValue(key: string) {
    return this.redis.get(this.cacheKey(key));
  }

  async setCachedValue(key: string, value: string, ttlSeconds = 60) {
    this.validateTtl(ttlSeconds);
    await this.redis.set(this.cacheKey(key), value, 'EX', ttlSeconds);
  }

  async tryAcquireLock(key: string, token: string, ttlMilliseconds: number) {
    this.validateTtl(ttlMilliseconds);
    return (
      (await this.redis.set(
        this.lockKey(key),
        token,
        'PX',
        ttlMilliseconds,
        'NX',
      )) === 'OK'
    );
  }

  async releaseLock(key: string, token: string) {
    return (
      (await this.redis.eval(
        releaseLockScript,
        1,
        this.lockKey(key),
        token,
      )) === 1
    );
  }

  async incrementRateLimit(key: string, windowMilliseconds: number) {
    this.validateTtl(windowMilliseconds);
    const count = await this.redis.eval(
      incrementWindowScript,
      1,
      this.rateLimitKey(key),
      windowMilliseconds,
    );
    return Number(count);
  }

  async onModuleDestroy() {
    await Promise.all([
      this.worker.close(),
      this.queue.close(),
      this.redis.quit(),
    ]);
  }

  private cacheKey(key: string) {
    return `course:cache:${key}`;
  }

  private lockKey(key: string) {
    return `course:lock:${key}`;
  }

  private rateLimitKey(key: string) {
    return `course:limit:${key}`;
  }

  private validateTtl(ttl: number) {
    if (!Number.isSafeInteger(ttl) || ttl < 1) {
      throw new Error('Redis expiry must be a positive integer');
    }
  }
}
