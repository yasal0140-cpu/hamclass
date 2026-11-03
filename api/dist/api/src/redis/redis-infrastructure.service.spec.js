"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const redis_infrastructure_service_1 = require("./redis-infrastructure.service");
const redis_module_1 = require("./redis.module");
describe('RedisInfrastructureService', () => {
    it('does not register Redis providers when Redis is disabled', () => {
        expect(Reflect.getMetadata('providers', redis_module_1.RedisModule)).toEqual([]);
        expect(Reflect.getMetadata('exports', redis_module_1.RedisModule)).toEqual([]);
    });
    const redis = {
        get: jest.fn(),
        set: jest.fn(),
        eval: jest.fn(),
        quit: jest.fn(),
    };
    const queue = { add: jest.fn(), close: jest.fn() };
    const worker = {
        on: jest.fn(),
        close: jest.fn(),
    };
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        redis.get.mockResolvedValue(null);
        redis.set.mockResolvedValue('OK');
        redis.eval.mockResolvedValue(1);
        redis.quit.mockResolvedValue('OK');
        queue.add.mockResolvedValue({ id: 'job-1' });
        queue.close.mockResolvedValue(undefined);
        worker.close.mockResolvedValue(undefined);
        service = new redis_infrastructure_service_1.RedisInfrastructureService(redis, queue, worker);
    });
    it('queues asynchronous work without putting correctness state in Redis', async () => {
        await expect(service.enqueue('ping', {})).resolves.toMatchObject({
            id: 'job-1',
        });
        expect(queue.add).toHaveBeenCalledWith('ping', {}, { removeOnComplete: 100, removeOnFail: 100 });
    });
    it('namespaces cache keys and sets an expiry', async () => {
        await service.setCachedValue('courses', '[]', 30);
        expect(redis.set).toHaveBeenCalledWith('course:cache:courses', '[]', 'EX', 30);
        await service.getCachedValue('courses');
        expect(redis.get).toHaveBeenCalledWith('course:cache:courses');
    });
    it('uses an atomic token-checked lock and release', async () => {
        await service.tryAcquireLock('booking-1', 'token-1', 5000);
        expect(redis.set).toHaveBeenCalledWith('course:lock:booking-1', 'token-1', 'PX', 5000, 'NX');
        await service.releaseLock('booking-1', 'token-1');
        expect(redis.eval).toHaveBeenCalledWith(expect.stringContaining("redis.call('get'"), 1, 'course:lock:booking-1', 'token-1');
    });
    it('uses one atomic expiring counter for rate limits', async () => {
        await service.incrementRateLimit('login:127.0.0.1', 60_000);
        expect(redis.eval).toHaveBeenCalledWith(expect.stringContaining("redis.call('incr'"), 1, 'course:limit:login:127.0.0.1', 60_000);
    });
    it('rejects invalid expiry values', async () => {
        await expect(service.setCachedValue('key', 'value', 0)).rejects.toThrow('Redis expiry must be a positive integer');
        await expect(service.tryAcquireLock('key', 'token', -1)).rejects.toThrow('Redis expiry must be a positive integer');
    });
});
//# sourceMappingURL=redis-infrastructure.service.spec.js.map