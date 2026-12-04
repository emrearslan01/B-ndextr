import { describe, expect, it } from 'vitest';
import { formatKurus, parseTlToKurus, formatRateBp } from '../src/money';

describe('formatKurus', () => {
  it('formats kuruş as tr-TR lira', () => {
    expect(formatKurus(349900)).toBe('₺3.499,00');
    expect(formatKurus(5)).toBe('₺0,05');
    expect(formatKurus(0)).toBe('₺0,00');
    expect(formatKurus(123456789)).toBe('₺1.234.567,89');
  });

  it('rejects non-integers', () => {
    expect(() => formatKurus(10.5)).toThrow(TypeError);
  });
});

describe('parseTlToKurus', () => {
  it.each([
    ['3.499,00', 349900],
    ['3499,5', 349950],
    ['3499', 349900],
    ['3499.99', 349999],
    ['₺ 1.000', 100000],
    ['0,01', 1],
  ])('%s → %i', (input, expected) => {
    expect(parseTlToKurus(input)).toBe(expected);
  });

  it('treats a dot with two decimals as a decimal point', () => expect(parseTlToKurus('3.49')).toBe(349));

  it.each(['', 'abc', '-5', '1,234', '12,345,00'])('rejects %s', (input) => {
    expect(parseTlToKurus(input)).toBeNull();
  });
});

describe('formatRateBp', () => {
  it('formats basis points', () => {
    expect(formatRateBp(2000)).toBe('%20');
    expect(formatRateBp(150)).toBe('%1,5');
  });
});

import { ablativeSuffix, formatFromPrice } from '../src/money';

describe('ablativeSuffix', () => {
  it.each([
    [3499, 'dan'],
    [2000, 'den'],
    [40, 'tan'],
    [100, 'den'],
    [1_000_000, 'dan'],
    [5, 'ten'],
    [6, 'dan'],
    [70, 'ten'],
  ])('%i → %s', (n, s) => expect(ablativeSuffix(n)).toBe(s));

  it('builds the landing price phrase', () => {
    expect(formatFromPrice(349900)).toBe("₺3.499'dan");
    expect(formatFromPrice(299950)).toBe("₺2.999,50'dan");
  });
});
