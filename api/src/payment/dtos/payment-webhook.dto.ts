import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PaymentWebhookDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  provider!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  providerRef!: string;

  @IsIn(['success', 'completed', 'paid', 'failed', 'cancelled'])
  status!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  gatewayFee?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  idempotencyKey?: string;
}
