import {
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @Matches(/\S/, { message: 'Name must not be blank' })
  @IsAllowedPublicText()
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username must contain only letters, numbers, and underscores',
  })
  username?: string;

  @IsOptional()
  @IsUUID()
  universityId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'Major must not be blank' })
  @IsAllowedPublicText()
  major?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @IsAllowedPublicText()
  biography?: string;
}
