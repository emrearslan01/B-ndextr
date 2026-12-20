import { assertKurus, type Kurus } from './money';

/**
 * Price calculation shared by the cart (display only) and the API (authoritative).
 * Prices are VAT-inclusive; the VAT contained in the total is derived from it.
 */

export interface PricingLine {
  unitPriceKurus: Kurus;
  qty: number;
}

export interface ShippingRules {
  shippingFeeKurus: Kurus;
  /** Orders whose subtotal reaches this amount ship free. null = never free. */
  freeShippingThresholdKurus: Kurus | null;
}

export interface Totals {
  subtotalKurus: Kurus;
  shippingKurus: Kurus;
  /** VAT included in totalKurus (not added on top). */
  vatKurus: Kurus;
  vatRateBp: number;
  totalKurus: Kurus;
}

export function shippingFor(subtotalKurus: Kurus, rules: ShippingRules): Kurus {
  if (subtotalKurus === 0) return 0;
  const { freeShippingThresholdKurus: threshold } = rules;
  if (threshold !== null && subtotalKurus >= threshold) return 0;
  return rules.shippingFeeKurus;
}

/**
 * VAT contained in a VAT-inclusive amount: amount × rate / (1 + rate),
 * rounded half-up to the kuruş. rateBp is in basis points (20 % = 2000).
 */
export function includedVat(amountKurus: Kurus, rateBp: number): Kurus {
  assertKurus(amountKurus);
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > 10_000) {
    throw new RangeError(`invalid VAT rate ${rateBp}`);
  }
  // Integer arithmetic: round(a*r / (10000+r)) = floor((2*a*r + d) / (2*d))
  const d = 10_000 + rateBp;
  return Math.floor((2 * amountKurus * rateBp + d) / (2 * d));
}

export function calculateTotals(lines: readonly PricingLine[], rules: ShippingRules, vatRateBp: number): Totals {
  let subtotalKurus = 0;
  for (const line of lines) {
    assertKurus(line.unitPriceKurus, 'unitPriceKurus');
    if (!Number.isInteger(line.qty) || line.qty < 1) throw new RangeError(`invalid qty ${line.qty}`);
    subtotalKurus += line.unitPriceKurus * line.qty;
  }
  assertKurus(subtotalKurus, 'subtotal');
  const shippingKurus = shippingFor(subtotalKurus, rules);
  const totalKurus = subtotalKurus + shippingKurus;
  return {
    subtotalKurus,
    shippingKurus,
    vatKurus: includedVat(totalKurus, vatRateBp),
    vatRateBp,
    totalKurus,
  };
}
