import { IsDateString, IsUUID } from 'class-validator';

export default class CreateBookingDto {
  @IsUUID()
  adId!: string;

  @IsDateString()
  startTime!: string;

  @IsDateString()
  endTime!: string;
}
