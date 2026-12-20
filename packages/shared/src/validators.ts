/** Turkish identity / tax number / phone validation. Pure functions, no I/O. */

const digitsOf = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0) - 48);

/**
 * T.C. Kimlik No: 11 digits, first digit not 0,
 *   d10 = ((d1+d3+d5+d7+d9)·7 − (d2+d4+d6+d8)) mod 10
 *   d11 = (d1+…+d10) mod 10
 */
export function isValidTckn(value: string): boolean {
  if (!/^[1-9]\d{10}$/.test(value)) return false;
  const d = digitsOf(value) as [number, number, number, number, number, number, number, number, number, number, number];
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  if (d10 !== d[9]) return false;
  const sum10 = d.slice(0, 10).reduce((a, b) => a + b, 0);
  return sum10 % 10 === d[10];
}

/**
 * Vergi Kimlik No (10 digits), GİB check-digit algorithm:
 *   for i = 0..8: t = (dᵢ + 9 − i) mod 10; v = (t · 2^(9−i)) mod 9; if t ≠ 0 and v = 0 then v = 9
 *   check = (10 − (Σv mod 10)) mod 10
 */
export function isValidVkn(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false;
  const d = digitsOf(value);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const t = ((d[i] ?? 0) + 9 - i) % 10;
    if (t === 0) continue;
    let v = (t * 2 ** (9 - i)) % 9;
    if (v === 0) v = 9;
    sum += v;
  }
  return (10 - (sum % 10)) % 10 === d[9];
}

/**
 * Normalises a Turkish mobile number to E.164 (+905XXXXXXXXX).
 * Accepts "0532 123 45 67", "+90 (532) 123-4567", "5321234567", "905321234567".
 * Returns null when it is not a Turkish mobile number.
 */
export function normalizeTrPhone(input: string): string | null {
  let digits = input.replace(/[\s().-]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 12 && digits.startsWith('90')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^5\d{9}$/.test(digits)) return null;
  return `+90${digits}`;
}

/** +905321234567 → "0532 123 45 67" */
export function formatTrPhone(e164: string): string {
  const m = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}

/** Masks an e-mail for logs/UI where it must not be shown in full: "a***@g***.com". */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${local.slice(0, 1)}***@${host.slice(0, 1)}***${tld}`;
}
