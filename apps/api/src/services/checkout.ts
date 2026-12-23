import {
  calculateTotals,
  MAX_QTY_PER_LINE,
  variantName,
  type CheckoutData,
  type QuoteLine,
  type QuoteResponse,
  type Settings,
} from '@bindex/shared';
import type { Db } from '../db/client';
import type { VariantRow } from '../db/schema';
import { conflict } from '../lib/errors';
import { canSell, freeQty, getVariantsBySku } from './catalog';
import { getSettings } from './settings';

export interface PricedLine extends QuoteLine {
  /** true when this line must hold a stock reservation (variant is in_stock). */
  reserve: boolean;
  variant: VariantRow;
}

export interface PricedCart extends Omit<QuoteResponse, 'lines'> {
  lines: PricedLine[];
  settings: Settings;
}

/**
 * Prices a cart from the database. The client only ever sends SKU + quantity;
 * prices, shipping, VAT and the total are computed here. Unsellable lines raise
 * a 409 whose `fields` point at the offending cart line.
 */
export async function priceCart(db: Db, items: ReadonlyArray<{ sku: string; qty: number; customName?: string | undefined }>): Promise<PricedCart> {
  const [variants, settings] = await Promise.all([getVariantsBySku(db, items.map((i) => i.sku)), getSettings(db)]);

  // One variant can be on several lines (different names), so stock is checked against their sum.
  const wanted = new Map<string, number>();
  for (const i of items) wanted.set(i.sku, (wanted.get(i.sku) ?? 0) + i.qty);

  const fields: Record<string, string> = {};
  const lines: PricedLine[] = [];
  items.forEach((item, i) => {
    const v = variants.get(item.sku);
    if (!v || !v.productActive || !canSell(v)) {
      fields[`items.${i}`] = 'Bu ürün şu an satışta değil. Lütfen sepetinden çıkar.';
      return;
    }
    if (v.stockMode === 'in_stock' && freeQty(v) < wanted.get(item.sku)!) {
      const left = freeQty(v);
      fields[`items.${i}`] = `Bu üründen stokta yalnızca ${left} adet kaldı.`;
      return;
    }
    if (item.qty > MAX_QTY_PER_LINE) {
      fields[`items.${i}`] = `Tek seferde en fazla ${MAX_QTY_PER_LINE} adet alınabilir.`;
      return;
    }
    lines.push({
      sku: v.sku,
      name: v.productName,
      variantName: variantName(v.colorName, v.pullName),
      customName: item.customName ?? null,
      unitPriceKurus: v.priceKurus,
      qty: item.qty,
      lineTotalKurus: v.priceKurus * item.qty,
      stockMode: v.stockMode,
      preorderEtaText: v.stockMode === 'preorder' ? v.preorderEtaText : null,
      reserve: v.stockMode === 'in_stock',
      variant: v,
    });
  });
  if (Object.keys(fields).length > 0) {
    throw conflict('Sepetindeki bazı ürünler değişti. Lütfen sepetini kontrol et.', 'cart_changed', fields);
  }

  const totals = calculateTotals(lines, settings, settings.vatRateBp);
  return { lines, settings, ...totals };
}

export function toQuoteResponse(cart: PricedCart): QuoteResponse {
  return {
    lines: cart.lines.map(({ reserve: _r, variant: _v, ...line }) => line),
    subtotalKurus: cart.subtotalKurus,
    shippingKurus: cart.shippingKurus,
    vatKurus: cart.vatKurus,
    vatRateBp: cart.vatRateBp,
    totalKurus: cart.totalKurus,
  };
}

/** Order snapshot columns derived from the validated checkout form. */
export function customerColumns(data: CheckoutData) {
  const b = data.billing;
  return {
    first_name: data.contact.firstName,
    last_name: data.contact.lastName,
    email: data.contact.email,
    phone: data.contact.phone,
    ship_city: data.shippingAddress.city,
    ship_district: data.shippingAddress.district,
    ship_address: data.shippingAddress.addressLine,
    ship_postal_code: data.shippingAddress.postalCode ?? null,
    billing_type: b.type,
    billing_name: b.type === 'individual' ? b.fullName : null,
    billing_tckn: b.type === 'individual' ? (b.tckn ?? null) : null,
    billing_company: b.type === 'corporate' ? b.companyName : null,
    billing_tax_office: b.type === 'corporate' ? b.taxOffice : null,
    billing_tax_number: b.type === 'corporate' ? b.taxNumber : null,
    billing_same_as_shipping: data.billingSameAsShipping ? 1 : 0,
    bill_city: data.billingAddress.city,
    bill_district: data.billingAddress.district,
    bill_address: data.billingAddress.addressLine,
    bill_postal_code: data.billingAddress.postalCode ?? null,
  };
}
