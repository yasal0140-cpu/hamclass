import { IsString, MinLength } from 'class-validator';

export class ReauthenticateDto {
  @IsString()
  @MinLength(8)
  password!: string;
}
