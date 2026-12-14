import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

/**
 * Ad edit schema. Only owner-editable fields are accepted; moderation/status,
 * ownership, normalization, and commission fields can never be mass-assigned
 * from the request body.
 */
export class UpdateAdDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  @IsAllowedPublicText()
  courseTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @IsAllowedPublicText()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @IsAllowedPublicText()
  topics?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  availabilityText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  level?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(10000000)
  pricePerHour?: number;

  @IsOptional()
  @IsIn(['online', 'in_person', 'both'])
  deliveryMode?: 'online' | 'in_person' | 'both';
}
