import { Module } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import {
  COURSE_QUEUE,
  COURSE_WORKER,
  REDIS_CLIENT,
  RedisInfrastructureService,
} from './redis-infrastructure.service';

const redisEnabled = process.env.REDIS_ENABLED === 'true';
const redisProviders = [
  {
    provide: REDIS_CLIENT,
    useFactory: () =>
      new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
        maxRetriesPerRequest: null,
      }),
  },
  {
    provide: COURSE_QUEUE,
    inject: [REDIS_CLIENT],
    useFactory: (redis: IORedis) =>
      new Queue('course-jobs', { connection: redis }),
  },
  {
    provide: COURSE_WORKER,
    inject: [REDIS_CLIENT],
    useFactory: (redis: IORedis) =>
      new Worker(
        'course-jobs',
        async (job: Job) => {
          if (job.name !== 'ping') {
            throw new Error(`No worker registered for job "${job.name}"`);
          }
          return 'pong';
        },
        { connection: redis },
      ),
  },
  {
    provide: RedisInfrastructureService,
    inject: [REDIS_CLIENT, COURSE_QUEUE, COURSE_WORKER],
    useFactory: (redis: IORedis, queue: Queue, worker: Worker) =>
      new RedisInfrastructureService(redis, queue, worker),
  },
];

@Module({
  providers: redisEnabled ? redisProviders : [],
  exports: redisEnabled ? [RedisInfrastructureService] : [],
})
export class RedisModule {}
