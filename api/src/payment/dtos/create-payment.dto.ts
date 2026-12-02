import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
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
