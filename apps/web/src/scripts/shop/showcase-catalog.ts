import { calculateTotals, variantName, type ProductsResponse, type QuoteResponse } from '@bindex/shared';
import { SHOWCASE_PRICE_KURUS } from '../../lib/showcase';
import { COVER, PULLS } from '../config';
import type { CartLine } from './cart';

// Stands in for /api/products and /api/checkout/quote on the showcase build. Same values as apps/api/seed/seed.sql.
const SKU: Record<string, string> = { gold: 'GLD', purple: 'PRP', green: 'GRN', blue: 'BLU', red: 'RED' };

export const showcaseProducts: ProductsResponse = {
  product: {
    slug: 'bindex-organizer',
    name: 'BINDEX Standart',
    imageUrl: '/assets/img/binder-320.webp',
    minPriceKurus: SHOWCASE_PRICE_KURUS,
    variants: PULLS.map((p) => ({
      sku: `BDX-BLK-${SKU[p.id]}`,
      color: COVER.id,
      colorName: COVER.name,
      pull: p.id,
      pullName: p.name,
      priceKurus: SHOWCASE_PRICE_KURUS,
      stockMode: 'preorder',
      purchasable: true,
      availableQty: null,
      preorderEtaText: 'Siparişten sonra 3–4 hafta içinde',
    })),
  },
  shipping: { shippingFeeKurus: 0, freeShippingThresholdKurus: null },
  vatRateBp: 2000,
};

export function showcaseQuote(items: readonly CartLine[]): QuoteResponse {
  const { product, shipping, vatRateBp } = showcaseProducts;
  const lines = items.flatMap((item) => {
    const v = product.variants.find((x) => x.sku === item.sku);
    return v
      ? [{
          sku: v.sku,
          name: product.name,
          variantName: variantName(v.colorName, v.pullName),
          customName: item.customName ?? null,
          unitPriceKurus: v.priceKurus,
          qty: item.qty,
          lineTotalKurus: v.priceKurus * item.qty,
          stockMode: v.stockMode,
          preorderEtaText: v.preorderEtaText,
        }]
      : [];
  });
  return { lines, ...calculateTotals(lines, shipping, vatRateBp) };
}
