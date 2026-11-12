import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Min,
} from 'class-validator';

export class CounterProposeDto {
  @IsDateString()
  counterStartTime!: string;

  @IsDateString()
  counterEndTime!: string;

  @IsNumber()
  @Min(1000)
  counterPrice!: number;
}

export class SetSessionLinkDto {
  @IsString()
  @IsUrl({ protocols: ['https'] })
  sessionLink!: string;
}

export class AcceptCounterProposeDto {
  // No additional fields needed
}

export class DeclineCounterProposeDto {
  // No additional fields needed
}

export class ConfirmCompletionDto {
  // No additional fields needed
}

export class PricePreviewDto {
  @IsString()
  adId!: string;

  @IsDateString()
  startTime!: string;

  @IsDateString()
  endTime!: string;
}

export class CreateBookingWithMessageDto {
  @IsString()
  adId!: string;

  @IsDateString()
  startTime!: string;

  @IsDateString()
  endTime!: string;

  @IsOptional()
  @IsString()
  message?: string;
}
