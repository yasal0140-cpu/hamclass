import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export default class CreateResourceDto {
  @IsString()
  userId!: string;

  @IsString()
  @IsAllowedPublicText()
  title!: string;

  @IsString()
  @IsAllowedPublicText()
  course!: string;

  @IsIn(['book', 'notes', 'summary'])
  type!: 'book' | 'notes' | 'summary';

  @IsIn(['new', 'good', 'fair'])
  condition!: 'new' | 'good' | 'fair';

  @IsInt()
  @Min(0)
  price!: number;

  @IsOptional()
  @IsBoolean()
  isDigital?: boolean;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  description?: string;
}
