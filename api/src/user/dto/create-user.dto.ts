import {
  IsEmail,
  IsString,
  MinLength,
  IsOptional,
  IsUUID,
  IsBoolean,
  Equals,
  Matches,
  MaxLength,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { IsAllowedPublicText } from '../../shared/public-text.validator';
import { normalizeEmail, normalizeUsername } from '../identity';

export class CreateUserDto {
  @IsString()
  @MaxLength(100)
  @IsAllowedPublicText()
  name!: string;

  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  email!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[\p{L}\p{N}_.-]+$/u)
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeUsername(value) : value,
  )
  username!: string;

  @IsOptional()
  @IsUUID()
  universityId?: string;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  major?: string;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  biography?: string;

  @IsString()
  @MinLength(12)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
  password!: string;

  @IsBoolean()
  @Equals(true)
  adultConfirmed!: boolean;

  @IsBoolean()
  @Equals(true)
  termsAccepted!: boolean;

  @IsBoolean()
  @Equals(true)
  privacyAccepted!: boolean;
}

export class ConfirmAdultDto {
  @IsBoolean()
  @Equals(true)
  adultConfirmed!: boolean;
}

export class PasswordResetRequestDto {
  @IsEmail()
  email!: string;
}

export class PasswordResetConfirmDto {
  @IsString()
  @Length(64, 64)
  token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
  password!: string;
}

export class AccountConfirmationDto {
  @IsString()
  password!: string;
}
