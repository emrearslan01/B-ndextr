/**
 * Money helpers. Every amount in the system is an integer number of kuruş
 * (1 TL = 100 kuruş). Floats never touch an amount.
 */

export type Kurus = number;

const formatter = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function assertKurus(value: number, label = 'amount'): asserts value is Kurus {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${label} must be an integer number of kuruş, got ${value}`);
  }
}

/** 349900 → "₺3.499,00" */
export function formatKurus(kurus: Kurus): string {
  assertKurus(kurus);
  // Intl works on numbers; dividing an integer by 100 is exact enough for display
  // (amounts are far below 2^53), but we never feed the result back into math.
  return formatter.format(kurus / 100);
}

/**
 * Parses a TL amount typed by a person ("3.499,00", "3499,5", "3499") into kuruş.
 * Uses string arithmetic only. Returns null for anything that is not a valid,
 * non-negative amount with at most two decimals.
 */
export function parseTlToKurus(input: string): Kurus | null {
  const s = input.trim().replace(/\s|₺|TL/gi, '');
  // Turkish format: dots for thousands, comma for decimals. Also accept a plain "3499.50".
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+(,\d{1,2})?$/.test(s)) {
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+(\.\d{1,2})?$/.test(s)) {
    normalized = s;
  } else {
    return null;
  }
  const [whole = '0', frac = ''] = normalized.split('.');
  const kurus = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(kurus) ? kurus : null;
}

/** 2000 basis points → "%20" */
export function formatRateBp(bp: number): string {
  const pct = bp / 100;
  return `%${Number.isInteger(pct) ? pct : pct.toLocaleString('tr-TR')}`;
}
