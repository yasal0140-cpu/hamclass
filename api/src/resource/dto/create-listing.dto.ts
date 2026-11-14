import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

const LISTING_TYPES = ['notes', 'summary', 'slides', 'other'] as const;

export default class CreateListingDto {
  @IsString()
  @IsAllowedPublicText()
  title!: string;

  @IsString()
  @IsAllowedPublicText()
  course!: string;

  @IsIn(LISTING_TYPES)
  type!: (typeof LISTING_TYPES)[number];

  /** Integer IRR price, 100 toman – 1,000,000 toman. */
  @IsInt()
  @Min(1000)
  @Max(10000000)
  price!: number;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  description?: string;

  @IsOptional()
  @IsUUID()
  universityId?: string;

  /** Omit for unlimited downloads. */
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  /** Rights attestation checkbox; must be true. */
  @IsBoolean()
  rightsAttested!: boolean;
}
