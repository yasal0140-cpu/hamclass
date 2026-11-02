import {
  IsEmail,
  IsString,
  MinLength,
  IsOptional,
  IsUUID,
  IsBoolean,
  Equals,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export class CreateUserDto {
  @IsString()
  @IsAllowedPublicText()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(3)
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
  @MinLength(6)
  password!: string;

  @IsBoolean()
  @Equals(true)
  adultConfirmed!: boolean;
}

export class ConfirmAdultDto {
  @IsBoolean()
  @Equals(true)
  adultConfirmed!: boolean;
}
