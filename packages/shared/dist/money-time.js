"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rialsToToman = rialsToToman;
exports.calculateClassAmounts = calculateClassAmounts;
exports.parseUtcInstant = parseUtcInstant;
exports.formatTehranTime = formatTehranTime;
exports.formatToman = formatToman;
exports.formatJalaliDate = formatJalaliDate;
exports.jalaliDateToGregorian = jalaliDateToGregorian;
exports.tehranDateTimeToUtc = tehranDateTimeToUtc;
exports.containsProhibitedPublicText = containsProhibitedPublicText;
const RIALS_PER_TOMAN = 10;
const DEFAULT_COMMISSION_PERCENT = 12;
const PERCENT_BASE = BigInt(100);
function assertSafeInteger(value, label) {
    if (!Number.isSafeInteger(value)) {
        throw new RangeError(`${label} must be a safe integer`);
    }
}
function rialsToToman(rials) {
    assertSafeInteger(rials, 'Rial amount');
    return rials / RIALS_PER_TOMAN;
}
function calculateClassAmounts(grossRials, commissionPercent = DEFAULT_COMMISSION_PERCENT) {
    assertSafeInteger(grossRials, 'Gross amount');
    if (grossRials < 0) {
        throw new RangeError('Gross amount cannot be negative');
    }
    if (!Number.isInteger(commissionPercent) ||
        commissionPercent < 0 ||
        commissionPercent > 100) {
        throw new RangeError('Commission percent must be an integer from 0 to 100');
    }
    const percent = BigInt(commissionPercent);
    const roundedCommission = (BigInt(grossRials) * percent + PERCENT_BASE / BigInt(2)) / PERCENT_BASE;
    const commissionRials = Number(roundedCommission);
    return {
        grossRials,
        commissionRials,
        tutorShareRials: grossRials - commissionRials,
    };
}
function parseUtcInstant(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
        throw new RangeError('Timestamp must be a UTC ISO-8601 instant');
    }
    const instant = new Date(value);
    if (Number.isNaN(instant.getTime())) {
        throw new RangeError('Timestamp must be a valid instant');
    }
    return instant;
}
function formatTehranTime(instant) {
    if (Number.isNaN(instant.getTime())) {
        throw new RangeError('Timestamp must be a valid instant');
    }
    const formatted = new Intl.DateTimeFormat('fa-IR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Asia/Tehran',
    }).format(instant);
    return `${formatted} (تهران)`;
}
function formatToman(rials) {
    assertSafeInteger(rials, 'Rial amount');
    const toman = rials / RIALS_PER_TOMAN;
    return `${new Intl.NumberFormat('fa-IR', {
        maximumFractionDigits: 1,
    }).format(toman)} تومان`;
}
const persianDateFormat = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone: 'UTC',
});
function getPersianDate(date) {
    const parts = persianDateFormat.formatToParts(date);
    return {
        year: Number(parts.find((part) => part.type === 'year')?.value),
        month: Number(parts.find((part) => part.type === 'month')?.value),
        day: Number(parts.find((part) => part.type === 'day')?.value),
    };
}
function formatJalaliDate(date) {
    if (Number.isNaN(date.getTime())) {
        throw new RangeError('Timestamp must be a valid instant');
    }
    const parts = getPersianDate(date);
    return `${parts.year}/${String(parts.month).padStart(2, '0')}/${String(parts.day).padStart(2, '0')}`;
}
function jalaliDateToGregorian(value) {
    const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(value);
    if (!match) {
        throw new RangeError('Date must use the Jalali YYYY/MM/DD format');
    }
    const [, yearText, monthText, dayText] = match;
    const target = {
        year: Number(yearText),
        month: Number(monthText),
        day: Number(dayText),
    };
    if (target.year < 1200 ||
        target.year > 1600 ||
        target.month < 1 ||
        target.month > 12 ||
        target.day < 1 ||
        target.day > 31) {
        throw new RangeError('Jalali date is outside the supported calendar');
    }
    const firstDay = Date.UTC(target.year + 620, 0, 1);
    const lastDay = Date.UTC(target.year + 623, 0, 1);
    let low = firstDay;
    let high = lastDay;
    while (low <= high) {
        const middle = Math.floor((low + high) / 2 / 86_400_000) * 86_400_000;
        const current = getPersianDate(new Date(middle));
        const comparison = current.year - target.year ||
            current.month - target.month ||
            current.day - target.day;
        if (comparison === 0) {
            return new Date(middle).toISOString().slice(0, 10);
        }
        if (comparison < 0) {
            low = middle + 86_400_000;
        }
        else {
            high = middle - 86_400_000;
        }
    }
    throw new RangeError('Jalali date does not exist');
}
function tehranDateTimeToUtc(gregorianDate, time) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(gregorianDate);
    const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!dateMatch || !timeMatch) {
        throw new RangeError('Date and time must be valid local values');
    }
    const [, year, month, day] = dateMatch;
    const [, hour, minute] = timeMatch;
    const parsedDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (parsedDate.getUTCFullYear() !== Number(year) ||
        parsedDate.getUTCMonth() !== Number(month) - 1 ||
        parsedDate.getUTCDate() !== Number(day)) {
        throw new RangeError('Date is invalid');
    }
    const targetWallTime = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
    const formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Tehran',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
    let candidate = targetWallTime;
    for (let attempt = 0; attempt < 3; attempt += 1) {
        const parts = formatter.formatToParts(new Date(candidate));
        const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
        const observedWallTime = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute);
        candidate += targetWallTime - observedWallTime;
    }
    const utc = new Date(candidate);
    return utc.toISOString();
}
const digits = '۰۱۲۳۴۵۶۷۸۹';
function containsProhibitedPublicText(value) {
    const normalized = value
        .replace(/[۰-۹]/g, (digit) => String(digits.indexOf(digit)))
        .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
        .toLowerCase();
    return (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(normalized) ||
        /(?:\+?98[\s().-]?)?0?9[\s().-]*\d(?:[\s().-]*\d){8}/.test(normalized) ||
        /0[1-8](?:[\s().-]*\d){9}/.test(normalized) ||
        /(?:^|\s)@[a-z0-9_]{3,}/i.test(normalized) ||
        /\b(?:telegram|whatsapp|واتساپ|تلگرام)\b/i.test(normalized) ||
        /\b(?:pay\s+me\s+directly|pay\s+directly|direct\s+payment)\b/i.test(normalized) ||
        /پرداخت.{0,15}مستقیم|مستقیم.{0,15}پرداخت|مستقیم\s*واریز|کارت\s*به\s*کارت/.test(normalized));
}
