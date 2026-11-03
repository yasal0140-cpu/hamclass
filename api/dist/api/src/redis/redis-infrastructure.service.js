"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var RedisInfrastructureService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisInfrastructureService = exports.COURSE_WORKER = exports.COURSE_QUEUE = exports.REDIS_CLIENT = void 0;
const common_1 = require("@nestjs/common");
const bullmq_1 = require("bullmq");
const ioredis_1 = __importDefault(require("ioredis"));
const queueName = 'course-jobs';
const releaseLockScript = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
const incrementWindowScript = "local count = redis.call('incr', KEYS[1]); if count == 1 then redis.call('pexpire', KEYS[1], ARGV[1]); end; return count";
exports.REDIS_CLIENT = 'REDIS_CLIENT';
exports.COURSE_QUEUE = 'COURSE_QUEUE';
exports.COURSE_WORKER = 'COURSE_WORKER';
let RedisInfrastructureService = RedisInfrastructureService_1 = class RedisInfrastructureService {
    constructor(redis, queue, worker) {
        this.redis = redis;
        this.queue = queue;
        this.worker = worker;
        this.logger = new common_1.Logger(RedisInfrastructureService_1.name);
        this.worker.on('error', (error) => this.logger.error('Redis job worker error', error.stack));
        this.worker.on('failed', (job, error) => this.logger.error(`Redis job ${job?.id ?? 'unknown'} failed`, error.stack));
    }
    enqueue(name, data) {
        return this.queue.add(name, data, {
            removeOnComplete: 100,
            removeOnFail: 100,
        });
    }
    getCachedValue(key) {
        return this.redis.get(this.cacheKey(key));
    }
    async setCachedValue(key, value, ttlSeconds = 60) {
        this.validateTtl(ttlSeconds);
        await this.redis.set(this.cacheKey(key), value, 'EX', ttlSeconds);
    }
    async tryAcquireLock(key, token, ttlMilliseconds) {
        this.validateTtl(ttlMilliseconds);
        return ((await this.redis.set(this.lockKey(key), token, 'PX', ttlMilliseconds, 'NX')) === 'OK');
    }
    async releaseLock(key, token) {
        return ((await this.redis.eval(releaseLockScript, 1, this.lockKey(key), token)) === 1);
    }
    async incrementRateLimit(key, windowMilliseconds) {
        this.validateTtl(windowMilliseconds);
        const count = await this.redis.eval(incrementWindowScript, 1, this.rateLimitKey(key), windowMilliseconds);
        return Number(count);
    }
    async onModuleDestroy() {
        await Promise.all([
            this.worker.close(),
            this.queue.close(),
            this.redis.quit(),
        ]);
    }
    cacheKey(key) {
        return `course:cache:${key}`;
    }
    lockKey(key) {
        return `course:lock:${key}`;
    }
    rateLimitKey(key) {
        return `course:limit:${key}`;
    }
    validateTtl(ttl) {
        if (!Number.isSafeInteger(ttl) || ttl < 1) {
            throw new Error('Redis expiry must be a positive integer');
        }
    }
};
exports.RedisInfrastructureService = RedisInfrastructureService;
exports.RedisInfrastructureService = RedisInfrastructureService = RedisInfrastructureService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(exports.REDIS_CLIENT)),
    __param(1, (0, common_1.Inject)(exports.COURSE_QUEUE)),
    __param(2, (0, common_1.Inject)(exports.COURSE_WORKER)),
    __metadata("design:paramtypes", [ioredis_1.default,
        bullmq_1.Queue,
        bullmq_1.Worker])
], RedisInfrastructureService);
//# sourceMappingURL=redis-infrastructure.service.js.map