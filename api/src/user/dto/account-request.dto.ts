import { IsNotEmpty, IsString } from 'class-validator';

export class AccountRequestDto {
  @IsString()
  @IsNotEmpty()
  password!: string;
}
