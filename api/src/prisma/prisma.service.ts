import { PrismaClient } from '@prisma/client';

export class PrismaService extends PrismaClient {
  constructor() {
    super({
      // Full query logging is useful in development but distorts staging/prod
      // latency under load. Staging sets PRISMA_QUERY_LOG=false.
      log:
        process.env.PRISMA_QUERY_LOG === 'false'
          ? ['error', 'warn']
          : ['query', 'error', 'warn'],
    });
  }
}
