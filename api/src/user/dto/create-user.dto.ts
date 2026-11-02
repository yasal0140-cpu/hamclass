import {
  IsEmail,
  IsString,
  MinLength,
  IsOptional,
  IsUUID,
  IsBoolean,
  Equals,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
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
  major?: string;

  @IsOptional()
  @IsString()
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
