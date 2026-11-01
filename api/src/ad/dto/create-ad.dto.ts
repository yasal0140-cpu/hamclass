import {
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAdDto {
  @IsUUID()
  universityId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  courseTitle!: string;

  @IsInt()
  @Min(1)
  pricePerHour!: number;

  @IsIn(['online', 'in_person', 'both'])
  deliveryMode!: 'online' | 'in_person' | 'both';
}
