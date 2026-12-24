import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * D1 schema. Conventions:
 *  - money: integer kuruş (`*_kurus`), never REAL
 *  - time: integer milliseconds since epoch (`*_at`)
 *  - booleans: integer 0/1
 * Invariants that protect money and stock are enforced by CHECK constraints so
 * that even a buggy query cannot oversell or store a negative amount.
 */

const now = sql`(unixepoch('subsec') * 1000)`;
const createdAt = () => integer('created_at').notNull().default(now);
const updatedAt = () => integer('updated_at').notNull().default(now);

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const variants = sqliteTable(
  'variants',
  {
    sku: text('sku').primaryKey(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    color: text('color').notNull(),
    colorName: text('color_name').notNull(),
    pull: text('pull').notNull(),
    pullName: text('pull_name').notNull(),
    priceKurus: integer('price_kurus').notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    reservedQty: integer('reserved_qty').notNull().default(0),
    stockMode: text('stock_mode', { enum: ['in_stock', 'preorder', 'unavailable'] }).notNull().default('preorder'),
    preorderEtaText: text('preorder_eta_text'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('variants_product_color_pull').on(t.productId, t.color, t.pull),
    check('variants_price_positive', sql`${t.priceKurus} > 0`),
    check('variants_stock_non_negative', sql`${t.stockQty} >= 0`),
    check('variants_reserved_non_negative', sql`${t.reservedQty} >= 0`),
    // The oversell guard: a reservation that would exceed stock aborts the whole batch.
    check('variants_reserved_le_stock', sql`${t.reservedQty} <= ${t.stockQty}`),
    check('variants_stock_mode', sql`${t.stockMode} IN ('in_stock', 'preorder', 'unavailable')`),
  ],
);

export const ORDER_STATUS_SQL = `'pending_payment','paid','preparing','shipped','delivered','payment_failed','expired','cancelled','refunded'`;

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    publicNo: text('public_no').notNull().unique(),
    status: text('status').notNull().default('pending_payment'),
    /** SHA-256 of the one-time token that lets the buyer see /odeme/sonuc. */
    accessTokenHash: text('access_token_hash').notNull(),

    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),

    shipCity: text('ship_city').notNull(),
    shipDistrict: text('ship_district').notNull(),
    shipAddress: text('ship_address').notNull(),
    shipPostalCode: text('ship_postal_code'),

    billingType: text('billing_type', { enum: ['individual', 'corporate'] }).notNull(),
    billingName: text('billing_name'),
    billingTckn: text('billing_tckn'),
    billingCompany: text('billing_company'),
    billingTaxOffice: text('billing_tax_office'),
    billingTaxNumber: text('billing_tax_number'),
    billingSameAsShipping: integer('billing_same_as_shipping', { mode: 'boolean' }).notNull(),
    billCity: text('bill_city').notNull(),
    billDistrict: text('bill_district').notNull(),
    billAddress: text('bill_address').notNull(),
    billPostalCode: text('bill_postal_code'),

    subtotalKurus: integer('subtotal_kurus').notNull(),
    shippingKurus: integer('shipping_kurus').notNull(),
    vatRateBp: integer('vat_rate_bp').notNull(),
    vatKurus: integer('vat_kurus').notNull(),
    totalKurus: integer('total_kurus').notNull(),
    refundedKurus: integer('refunded_kurus').notNull().default(0),
    currency: text('currency').notNull().default('TRY'),

    paymentProvider: text('payment_provider').notNull(),
    paymentRef: text('payment_ref'),
    paidAt: integer('paid_at'),

    carrierId: text('carrier_id'),
    carrierName: text('carrier_name'),
    trackingNumber: text('tracking_number'),
    trackingUrl: text('tracking_url'),
    shippedAt: integer('shipped_at'),
    deliveredAt: integer('delivered_at'),
    cancelledAt: integer('cancelled_at'),
    refundedAt: integer('refunded_at'),

    distanceSalesAcceptedAt: integer('distance_sales_accepted_at').notNull(),
    kvkkAcknowledgedAt: integer('kvkk_acknowledged_at').notNull(),
    marketingConsent: integer('marketing_consent', { mode: 'boolean' }).notNull().default(false),
    marketingConsentAt: integer('marketing_consent_at'),
    consentIp: text('consent_ip'),

    expiresAt: integer('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('orders_status_created').on(t.status, t.createdAt),
    index('orders_email').on(t.email),
    index('orders_created').on(t.createdAt),
    uniqueIndex('orders_payment_ref').on(t.paymentProvider, t.paymentRef),
    check('orders_status', sql.raw(`status IN (${ORDER_STATUS_SQL})`)),
    check('orders_amounts_non_negative', sql`${t.subtotalKurus} >= 0 AND ${t.shippingKurus} >= 0 AND ${t.vatKurus} >= 0`),
    check('orders_total', sql`${t.totalKurus} = ${t.subtotalKurus} + ${t.shippingKurus}`),
    check('orders_refund_le_total', sql`${t.refundedKurus} >= 0 AND ${t.refundedKurus} <= ${t.totalKurus}`),
    check('orders_currency', sql`${t.currency} = 'TRY'`),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    sku: text('sku').notNull(),
    productName: text('product_name').notNull(),
    variantName: text('variant_name').notNull(),
    /** Name to print on the cover (capitals only). */
    customName: text('custom_name'),
    unitPriceKurus: integer('unit_price_kurus').notNull(),
    qty: integer('qty').notNull(),
    lineTotalKurus: integer('line_total_kurus').notNull(),
    stockMode: text('stock_mode').notNull(),
    preorderEtaText: text('preorder_eta_text'),
    /** 1 when this line holds a reservation in variants.reserved_qty (in_stock at order time). */
    reserved: integer('reserved', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    index('order_items_order').on(t.orderId),
    check('order_items_qty', sql`${t.qty} > 0`),
    check('order_items_line_total', sql`${t.lineTotalKurus} = ${t.unitPriceKurus} * ${t.qty}`),
  ],
);

export const orderEvents = sqliteTable(
  'order_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    type: text('type').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    /** "system", "customer", "payment:mock", "cron" or "admin:<email>" */
    actor: text('actor').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('order_events_order').on(t.orderId, t.createdAt)],
);

export const paymentEvents = sqliteTable(
  'payment_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    provider: text('provider').notNull(),
    orderId: text('order_id'),
    providerRef: text('provider_ref'),
    status: text('status'),
    amountKurus: integer('amount_kurus'),
    signatureValid: integer('signature_valid', { mode: 'boolean' }).notNull(),
    /** processed | duplicate | rejected | order_not_pending */
    result: text('result').notNull(),
    detail: text('detail'),
    raw: text('raw').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('payment_events_order').on(t.orderId)],
);

export const paymentSessions = sqliteTable('payment_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  orderId: text('order_id')
    .notNull()
    .references(() => orders.id),
  provider: text('provider').notNull(),
  amountKurus: integer('amount_kurus').notNull(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
  createdAt: createdAt(),
});

export const emailLog = sqliteTable(
  'email_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    type: text('type').notNull(),
    orderId: text('order_id'),
    recipient: text('recipient').notNull(),
    /** pending | sent | failed */
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    providerMessageId: text('provider_message_id'),
    /** Subject of the last render (no body is stored: it would duplicate personal data). */
    subject: text('subject'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // One mail of each type per order and recipient: retries reuse the row.
    uniqueIndex('email_log_once').on(t.type, t.orderId, t.recipient),
    index('email_log_status').on(t.status, t.attempts),
  ],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by'),
});

export const idempotencyKeys = sqliteTable(
  'idempotency_keys',
  {
    scope: text('scope').notNull(),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status'),
    responseBody: text('response_body'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.scope, t.key] }), index('idempotency_created').on(t.createdAt)],
);

export const counters = sqliteTable('counters', {
  name: text('name').primaryKey(),
  value: integer('value').notNull().default(0),
});

export const contactMessages = sqliteTable('contact_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  /** Set when an admin marks the message as answered. */
  handledAt: integer('handled_at'),
  handledBy: text('handled_by'),
  createdAt: createdAt(),
});

/** Editable site texts (see packages/shared/src/content.ts). Missing keys fall back to the defaults. */
export const siteContent = sqliteTable('site_content', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by'),
});

/** Votes on the questions of the home page. vote_totals is kept by triggers (migration 0004). */
export const votes = sqliteTable(
  'votes',
  {
    question: text('question').notNull(),
    voter: text('voter').notNull(),
    yes: integer('yes', { mode: 'boolean' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.question, t.voter] })],
);

export const voteTotals = sqliteTable('vote_totals', {
  question: text('question').primaryKey(),
  yes: integer('yes').notNull().default(0),
  no: integer('no').notNull().default(0),
});

export type OrderRow = typeof orders.$inferSelect;
export type VariantRow = typeof variants.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;
