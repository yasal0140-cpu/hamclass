"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeUniversityName = normalizeUniversityName;
exports.universitySlug = universitySlug;
const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
function normalizeUniversityName(value) {
    return value
        .normalize('NFKC')
        .replace(/[يى]/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/[\u200c\u200d]/g, ' ')
        .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
        .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('fa-IR');
}
function universitySlug(name, suffix) {
    const slug = name
        .normalize('NFKD')
        .toLocaleLowerCase('en')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return slug || `university-${suffix.slice(0, 8)}`;
}
//# sourceMappingURL=normalization.js.map