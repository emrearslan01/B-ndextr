import { AVAILABLE_QTY_DISPLAY_CAP, type PublicProduct, type PublicVariant } from '@bindex/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { products, variants, type VariantRow } from '../db/schema';

export const PRODUCT_ID = 'bindex-organizer';

export function freeQty(v: Pick<VariantRow, 'stockQty' | 'reservedQty'>): number {
  return Math.max(0, v.stockQty - v.reservedQty);
}

/** Whether `qty` units of this variant can be sold right now. */
export function canSell(v: Pick<VariantRow, 'active' | 'stockMode' | 'stockQty' | 'reservedQty'>, qty = 1): boolean {
  if (!v.active) return false;
  if (v.stockMode === 'unavailable') return false;
  if (v.stockMode === 'preorder') return true;
  return freeQty(v) >= qty;
}

export function toPublicVariant(v: VariantRow): PublicVariant {
  return {
    sku: v.sku,
    color: v.color,
    colorName: v.colorName,
    pull: v.pull,
    pullName: v.pullName,
    priceKurus: v.priceKurus,
    stockMode: v.stockMode,
    purchasable: canSell(v),
    availableQty: v.stockMode === 'in_stock' ? Math.min(freeQty(v), AVAILABLE_QTY_DISPLAY_CAP) : null,
    preorderEtaText: v.stockMode === 'preorder' ? v.preorderEtaText : null,
  };
}

export async function getPublicProduct(db: Db): Promise<PublicProduct | null> {
  const product = await db.query.products.findFirst({ where: eq(products.id, PRODUCT_ID) });
  if (!product?.active) return null;
  const rows = await db
    .select()
    .from(variants)
    .where(eq(variants.productId, PRODUCT_ID))
    .orderBy(asc(variants.sortOrder));
  const visible = rows.filter((v) => v.active);
  if (visible.length === 0) return null;
  return {
    slug: product.slug,
    name: product.name,
    imageUrl: product.imageUrl,
    minPriceKurus: Math.min(...visible.map((v) => v.priceKurus)),
    variants: visible.map(toPublicVariant),
  };
}

export async function getVariantsBySku(db: Db, skus: readonly string[]): Promise<Map<string, VariantRow & { productName: string; productActive: boolean }>> {
  if (skus.length === 0) return new Map();
  const rows = await db
    .select({ v: variants, productName: products.name, productActive: products.active })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(inArray(variants.sku, [...skus]));
  return new Map(rows.map((r) => [r.v.sku, { ...r.v, productName: r.productName, productActive: r.productActive }]));
}
