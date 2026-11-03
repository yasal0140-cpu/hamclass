"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisModule = void 0;
const common_1 = require("@nestjs/common");
const bullmq_1 = require("bullmq");
const ioredis_1 = __importDefault(require("ioredis"));
const redis_infrastructure_service_1 = require("./redis-infrastructure.service");
const redisEnabled = process.env.REDIS_ENABLED === 'true';
const redisProviders = [
    {
        provide: redis_infrastructure_service_1.REDIS_CLIENT,
        useFactory: () => new ioredis_1.default(process.env.REDIS_URL || 'redis://localhost:6379', {
            maxRetriesPerRequest: null,
        }),
    },
    {
        provide: redis_infrastructure_service_1.COURSE_QUEUE,
        inject: [redis_infrastructure_service_1.REDIS_CLIENT],
        useFactory: (redis) => new bullmq_1.Queue('course-jobs', { connection: redis }),
    },
    {
        provide: redis_infrastructure_service_1.COURSE_WORKER,
        inject: [redis_infrastructure_service_1.REDIS_CLIENT],
        useFactory: (redis) => new bullmq_1.Worker('course-jobs', async (job) => {
            if (job.name !== 'ping') {
                throw new Error(`No worker registered for job "${job.name}"`);
            }
            return 'pong';
        }, { connection: redis }),
    },
    {
        provide: redis_infrastructure_service_1.RedisInfrastructureService,
        inject: [redis_infrastructure_service_1.REDIS_CLIENT, redis_infrastructure_service_1.COURSE_QUEUE, redis_infrastructure_service_1.COURSE_WORKER],
        useFactory: (redis, queue, worker) => new redis_infrastructure_service_1.RedisInfrastructureService(redis, queue, worker),
    },
];
let RedisModule = class RedisModule {
};
exports.RedisModule = RedisModule;
exports.RedisModule = RedisModule = __decorate([
    (0, common_1.Module)({
        providers: redisEnabled ? redisProviders : [],
        exports: redisEnabled ? [redis_infrastructure_service_1.RedisInfrastructureService] : [],
    })
], RedisModule);
//# sourceMappingURL=redis.module.js.map