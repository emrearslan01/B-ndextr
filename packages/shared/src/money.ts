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

// Turkish ablative suffix (-dan/-den/-tan/-ten) for a whole number, chosen by how the
// number is read aloud: 3.499 → "dokuz" → 'dan; 2.000 → "bin" → 'den; 40 → "kırk" → 'tan.
const UNITS = ['', 'den', 'den', 'ten', 'ten', 'ten', 'dan', 'den', 'den', 'dan'] as const;
const TENS = ['', 'dan', 'den', 'dan', 'tan', 'den', 'tan', 'ten', 'den', 'dan'] as const;

export function ablativeSuffix(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`invalid number ${n}`);
  if (n === 0) return 'dan'; // sıfır
  const units = n % 10;
  if (units) return UNITS[units] ?? 'den';
  const tens = Math.floor(n / 10) % 10;
  if (tens) return TENS[tens] ?? 'den';
  if (Math.floor(n / 100) % 10) return 'den'; // yüz
  if (n % 1_000_000 !== 0) return 'den'; // bin
  if (n % 1_000_000_000 !== 0) return 'dan'; // milyon
  return 'dan'; // milyar
}

/** 349900 → "₺3.499" (drops ",00" for whole lira amounts). */
export function formatKurusShort(kurus: Kurus): string {
  const full = formatKurus(kurus);
  return kurus % 100 === 0 ? full.replace(/,00$/, '') : full;
}

/** 349900 → "₺3.499'dan" */
export function formatFromPrice(kurus: Kurus): string {
  return `${formatKurusShort(kurus)}'${ablativeSuffix(Math.floor(kurus / 100))}`;
}
