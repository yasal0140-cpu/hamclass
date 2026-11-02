import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export class CreateReviewDto {
  @IsString()
  bookingId!: string;

  @IsString()
  tutorId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  comment?: string;
}
