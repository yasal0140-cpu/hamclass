const RIALS_PER_TOMAN = 10;
const COMMISSION_PERCENT = 12n;
const PERCENT_BASE = 100n;

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer`);
  }
}

export function rialsToToman(rials: number): number {
  assertSafeInteger(rials, 'Rial amount');
  return rials / RIALS_PER_TOMAN;
}

export function calculateClassAmounts(grossRials: number): {
  grossRials: number;
  commissionRials: number;
  tutorShareRials: number;
} {
  assertSafeInteger(grossRials, 'Gross amount');
  if (grossRials < 0) {
    throw new RangeError('Gross amount cannot be negative');
  }

  const roundedCommission =
    (BigInt(grossRials) * COMMISSION_PERCENT + PERCENT_BASE / 2n) /
    PERCENT_BASE;
  const commissionRials = Number(roundedCommission);

  return {
    grossRials,
    commissionRials,
    tutorShareRials: grossRials - commissionRials,
  };
}

export function parseUtcInstant(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    throw new RangeError('Timestamp must be a UTC ISO-8601 instant');
  }

  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    throw new RangeError('Timestamp must be a valid instant');
  }

  return instant;
}

export function formatTehranTime(instant: Date): string {
  if (Number.isNaN(instant.getTime())) {
    throw new RangeError('Timestamp must be a valid instant');
  }

  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Tehran',
  }).format(instant);
}
