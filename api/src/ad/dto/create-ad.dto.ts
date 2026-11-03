import {
  IsIn,
  IsInt,
  IsString,
  IsOptional,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export class CreateAdDto {
  @IsUUID()
  universityId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  @IsAllowedPublicText()
  courseTitle!: string;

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

  @IsInt()
  @Min(1000) // 100 toman minimum
  @Max(10000000) // 1 million toman maximum
  pricePerHour!: number;

  @IsIn(['online', 'in_person', 'both'])
  deliveryMode!: 'online' | 'in_person' | 'both';
}
