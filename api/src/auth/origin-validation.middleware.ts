import { Injectable } from '@nestjs/common';
import {
  SESSION_COOKIE_NAME,
} from './session-cookie';

type RequestLike = {
  method?: string;
  headers: { cookie?: string; origin?: string };
};
type ResponseLike = {
  status(code: number): ResponseLike;
  json(body: unknown): void;
};

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class OriginValidationMiddleware {
  use(request: RequestLike, response: ResponseLike, next: () => void) {
    const hasSessionCookie = request.headers.cookie
      ?.split(';')
      .some((part) => part.trim().startsWith(`${SESSION_COOKIE_NAME}=`));
    if (!hasSessionCookie || !STATE_CHANGING_METHODS.has(request.method || '')) {
      next();
      return;
    }

    const expectedOrigin = new URL(
      process.env.CORS_ORIGIN ||
        process.env.FRONTEND_URL ||
        'http://localhost:3000',
    ).origin;
    if (request.headers.origin !== expectedOrigin) {
      response.status(403).json({
        statusCode: 403,
        message: 'Invalid request origin',
      });
      return;
    }
    next();
  }
}
