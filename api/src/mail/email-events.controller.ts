import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { timingSafeEqual } from 'crypto';
import { OutboxService } from './outbox.service';

class EmailEventDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;
}

function secretMatches(provided: string | undefined): boolean {
  const expected = process.env.EMAIL_WEBHOOK_SECRET;
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Provider bounce/complaint webhook. Hard bounces and complaints suppress the
 * address for all future transactional mail. The endpoint is public but
 * authenticated with a shared secret header (configure in the provider).
 */
@Controller('email-events')
export default class EmailEventsController {
  constructor(private readonly outbox: OutboxService) {}

  @Post('bounce')
  @HttpCode(202)
  async bounce(
    @Body() body: EmailEventDto,
    @Headers('x-email-webhook-secret') secret?: string,
  ) {
    if (!secretMatches(secret)) {
      throw new UnauthorizedException('Invalid email webhook secret');
    }
    return this.outbox.suppress({
      email: body.email,
      reason: 'bounce',
      source: body.source || 'provider-webhook',
      details: body.details,
    });
  }

  @Post('complaint')
  @HttpCode(202)
  async complaint(
    @Body() body: EmailEventDto,
    @Headers('x-email-webhook-secret') secret?: string,
  ) {
    if (!secretMatches(secret)) {
      throw new UnauthorizedException('Invalid email webhook secret');
    }
    return this.outbox.suppress({
      email: body.email,
      reason: 'complaint',
      source: body.source || 'provider-webhook',
      details: body.details,
    });
  }
}
