import { describe, expect, it } from 'vitest';
import { calculateTotals, includedVat, shippingFor } from '../src/pricing';

const rules = { shippingFeeKurus: 9900, freeShippingThresholdKurus: 500000 };

describe('includedVat', () => {
  it('extracts VAT from a VAT-inclusive amount', () => {
    // 3499,00 incl. 20 % → 583,17 VAT
    expect(includedVat(349900, 2000)).toBe(58317);
    expect(includedVat(120, 2000)).toBe(20);
    expect(includedVat(0, 2000)).toBe(0);
    expect(includedVat(349900, 0)).toBe(0);
  });

  it('rounds half up', () => {
    // 3 kuruş incl. 20 % = 0.5 → 1
    expect(includedVat(3, 2000)).toBe(1);
  });

  it('rejects invalid rates', () => {
    expect(() => includedVat(100, -1)).toThrow(RangeError);
    expect(() => includedVat(100, 10_001)).toThrow(RangeError);
  });
});

describe('shippingFor', () => {
  it('charges the fee below the threshold and nothing above', () => {
    expect(shippingFor(349900, rules)).toBe(9900);
    expect(shippingFor(500000, rules)).toBe(0);
    expect(shippingFor(0, rules)).toBe(0);
  });

  it('never ships free without a threshold', () => {
    expect(shippingFor(99_999_999, { shippingFeeKurus: 5000, freeShippingThresholdKurus: null })).toBe(5000);
  });
});

describe('calculateTotals', () => {
  it('sums lines, adds shipping and derives VAT from the total', () => {
    const t = calculateTotals([{ unitPriceKurus: 349900, qty: 1 }], rules, 2000);
    expect(t).toEqual({ subtotalKurus: 349900, shippingKurus: 9900, totalKurus: 359800, vatKurus: 59967, vatRateBp: 2000 });
  });

  it('applies free shipping once the threshold is reached', () => {
    const t = calculateTotals([{ unitPriceKurus: 349900, qty: 2 }], rules, 2000);
    expect(t.shippingKurus).toBe(0);
    expect(t.totalKurus).toBe(699800);
  });

  it('rejects fractional prices and quantities', () => {
    expect(() => calculateTotals([{ unitPriceKurus: 10.5, qty: 1 }], rules, 2000)).toThrow();
    expect(() => calculateTotals([{ unitPriceKurus: 100, qty: 0 }], rules, 2000)).toThrow();
  });
});
