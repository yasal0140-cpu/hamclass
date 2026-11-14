import { containsProhibitedPublicText } from './money-time';

/**
 * Phase 12 resource-specific prohibited-content rules. In addition to the
 * base contact-info/off-platform-payment filter, resource titles and
 * descriptions must not advertise pirated or scanned textbooks, leaked exam
 * content, unauthorized answer keys, malware/cracked software, personal-data
 * documents, or make deceptive "official/university-approved" claims.
 *
 * Persian text is matched directly; English text is matched lowercased after
 * Persian/Arabic digit normalization (same normalization as the base filter).
 */
const RESOURCE_TERMS: RegExp[] = [
  // Piracy / scanned textbooks
  /\bscanned\s+(textbook|book|pdf)/,
  /pirated/,
  /\bscan(?:ned)?\s+of\s+(the|a)\s+book/,
  /\bbook\s+scan\b/,
  /\bcopy\s+of\s+the\s+book\b/,
  /کتاب\s*اسکن/,
  /اسکن\s*کتاب/,
  /اسکن\s*شده/,
  /اسکن‌شده/,
  /فایل\s*اسکن/,
  /کپی\s*کتاب/,
  /نسخه\s*کپی/,
  // Leaked exams
  /\bleaked\s+(exam|quiz|midterm|final)/,
  /\bexam\s+leak/,
  /آزمون\s*لو/,
  /امتحان\s*لو/,
  /سوالات?\s*لو/,
  /سؤالات?\s*لو/,
  /لو\s*رفته/,
  /لورفته/,
  // Answer keys
  /\banswer\s+key\b/,
  /\banswer\s+sheet\b/,
  /\btest\s+bank\b/,
  /کلید\s*آزمون/,
  /کلید\s*امتحان/,
  /کلید\s*سوال/,
  /کلید\s*سؤال/,
  /پاسخ\s*نامه/,
  /پاسخنامه/,
  // Malware / cracked software distribution
  /\bcracked?\b/,
  /\bkeygen\b/,
  /\bkey\s*gen\b/,
  /\bnulled\b/,
  /\btorrent\b/,
  /کرک/,
  // Personal data documents
  /\bnational\s+id\s+(card|scan)/,
  /کد\s*ملی/,
  /کارت\s*ملی/,
  /شناسنامه/,
  // Deceptive claims of official endorsement
  /\bofficial(?:ly)\s+(?:university\s+)?(?:approved|endorsed)\b/,
  /تأیید\s*شده\s*توسط\s*دانشگاه/,
  /تایید\s*شده\s*توسط\s*دانشگاه/,
  /رسمی\s*دانشگاه/,
];

export function containsResourceProhibitedText(value: string): boolean {
  if (containsProhibitedPublicText(value)) {
    return true;
  }
  const normalized = value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .toLowerCase();

  return RESOURCE_TERMS.some((pattern) => pattern.test(normalized));
}
