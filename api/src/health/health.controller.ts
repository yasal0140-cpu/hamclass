import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const READINESS_TIMEOUT_MS = 3000;

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Backwards-compatible liveness probe. */
  @Get()
  getHealth() {
    return { status: 'ok' };
  }

  /** Process-only probe: no database or downstream dependency. */
  @Get('live')
  getLiveness() {
    return { status: 'ok' };
  }

  /** Readiness probe: the API is only ready when PostgreSQL answers. */
  @Get('ready')
  async getReadiness() {
    try {
      await this.withTimeout(
        this.prisma.$queryRaw`SELECT 1`,
        READINESS_TIMEOUT_MS,
      );
      return { status: 'ok', checks: { database: 'up' } };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        checks: { database: 'down' },
      });
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Readiness check timed out')),
            ms,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
