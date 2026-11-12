import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsAllowedPublicText } from '../../shared/public-text.validator';

export const REPORT_TARGET_TYPES = [
  'ad',
  'review',
  'user',
  'resource',
] as const;
export const REPORT_CATEGORIES = [
  'safety',
  'copyright',
  'fraud',
  'spam',
  'other',
] as const;

export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const HIGH_SEVERITY_CATEGORIES: readonly ReportCategory[] = [
  'safety',
  'copyright',
  'fraud',
];

// Course-project SLA defaults, in hours, ordered queues are sorted by these.
export const REPORT_SLA_HOURS: Record<ReportCategory, number> = {
  safety: 24,
  fraud: 24,
  copyright: 168, // 7 days
  spam: 336, // 14 days
  other: 336, // 14 days
};

export class CreateReportDto {
  @IsIn(REPORT_TARGET_TYPES)
  targetType!: ReportTargetType;

  @IsUUID()
  targetId!: string;

  @IsIn(REPORT_CATEGORIES)
  category!: ReportCategory;

  @IsOptional()
  @IsString()
  @IsAllowedPublicText()
  @MaxLength(2000)
  explanation?: string;
}
