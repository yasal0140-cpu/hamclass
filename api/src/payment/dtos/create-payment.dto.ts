import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * Server-side checkout schema. The provider is fixed by the server; amounts
 * are optional hints and are only accepted when they equal the resolved
 * booking/order split.
 */
export default class CreatePaymentDto {
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @IsOptional()
  @IsUUID()
  resourceOrderId?: string;

  @IsIn(['class', 'resource'])
  type!: 'class' | 'resource';

  @IsOptional()
  @IsInt()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  commission?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  tutorShare?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  idempotencyKey?: string;
}

/**
 * Buyer-relayed confirmation. The provider fee is intentionally absent: fees
 * are trusted only from the authenticated provider webhook, never from the
 * browser.
 */
export class ConfirmPaymentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  providerRef!: string;
}

/**
 * Learner declaration of a manual card-to-card transfer. Tracking code is
 * optional and free-form (card receipt number, last digits, etc.).
 */
export class SubmitManualCardPaymentDto {
  @IsUUID()
  bookingId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  trackingCode?: string;
}
