import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';

interface RequestForLogging {
  baseUrl: string;
  route?: { path: string | string[] };
}

interface ResponseForLogging {
  setHeader(name: string, value: string): void;
  on(event: 'finish', listener: () => void): void;
  statusCode: number;
}

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggingMiddleware.name);

  use(
    request: RequestForLogging,
    response: ResponseForLogging,
    next: () => void,
  ) {
    const requestId = randomUUID();
    const startTime = Date.now();
    response.setHeader('X-Request-Id', requestId);
    response.on('finish', () => {
      const route = request.route
        ? `${request.baseUrl}${Array.isArray(request.route.path) ? request.route.path.join('|') : request.route.path}`
        : 'unmatched';
      this.logger.log(
        JSON.stringify({
          requestId,
          route,
          latencyMs: Date.now() - startTime,
          status: response.statusCode,
        }),
      );
    });

    next();
  }
}
