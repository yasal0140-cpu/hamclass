import {
  IsString,
  IsOptional,
  IsUUID,
  IsBoolean,
  MinLength,
  MaxLength,
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  code?: string;

  @IsUUID()
  universityId!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
