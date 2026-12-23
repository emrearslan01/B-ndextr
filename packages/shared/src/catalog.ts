import type { Kurus } from './money';
import type { Settings, StockMode } from './schemas';
import type { OrderStatus } from './order-status';

/** Shape of GET /api/products. */
export interface PublicVariant {
  sku: string;
  color: string;
  colorName: string;
  pull: string;
  pullName: string;
  priceKurus: Kurus;
  stockMode: StockMode;
  /** false when stockMode is unavailable, or in_stock with no free stock. */
  purchasable: boolean;
  /** Free units for in_stock variants (capped for privacy of real stock levels). */
  availableQty: number | null;
  preorderEtaText: string | null;
}

export interface PublicProduct {
  slug: string;
  name: string;
  imageUrl: string;
  minPriceKurus: Kurus;
  variants: PublicVariant[];
}

export interface ProductsResponse {
  product: PublicProduct;
  shipping: Pick<Settings, 'shippingFeeKurus' | 'freeShippingThresholdKurus'>;
  vatRateBp: number;
}

export interface QuoteLine {
  sku: string;
  name: string;
  variantName: string;
  /** Name printed on the cover, if the customer asked for one. */
  customName: string | null;
  unitPriceKurus: Kurus;
  qty: number;
  lineTotalKurus: Kurus;
  stockMode: StockMode;
  preorderEtaText: string | null;
}

export interface QuoteResponse {
  lines: QuoteLine[];
  subtotalKurus: Kurus;
  shippingKurus: Kurus;
  vatKurus: Kurus;
  vatRateBp: number;
  totalKurus: Kurus;
}

/** Cap shown to customers so the exact warehouse count is not exposed. */
export const AVAILABLE_QTY_DISPLAY_CAP = 10;

export const variantName = (colorName: string, pullName: string): string => `${colorName} · ${pullName} çekecek`;

/**
 * What a customer may see about an order (result page, order tracking).
 * Deliberately minimal: no street address, phone, tax ids or e-mail —
 * only il / ilçe of the delivery address.
 */
export interface CustomerOrderSummary {
  publicNo: string;
  status: OrderStatus;
  statusLabel: string;
  createdAt: number;
  items: Array<{ name: string; variantName: string; customName: string | null; qty: number; unitPriceKurus: number; lineTotalKurus: number; preorderEtaText: string | null }>;
  subtotalKurus: number;
  shippingKurus: number;
  vatKurus: number;
  totalKurus: number;
  delivery: { city: string; district: string };
  shipment: { carrierName: string; trackingNumber: string; trackingUrl: string | null } | null;
  timeline: Array<{ status: OrderStatus; label: string; at: number }>;
}

