import type { CheckoutData } from '@bindex/shared';
import { eq } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb, isConstraintError, type Db } from '../db/client';
import { orderItems, orders, type OrderItemRow, type OrderRow } from '../db/schema';
import { HttpError, conflict } from '../lib/errors';
import { log } from '../lib/log';
import { randomToken, sha256Hex } from '../lib/crypto';
import { activeProvider } from '../payments/registry';
import type { CreatePaymentResult } from '../payments/provider';
import { customerColumns, priceCart } from './checkout';
import { transitionOrder } from './transitions';

/** Unpaid orders are expired (and their reservations released) after this. */
export const ORDER_PAYMENT_WINDOW_MS = 30 * 60 * 1000;

export interface CreatedOrder {
  orderId: string;
  publicNo: string;
  /** One-time secret that lets this browser see the result page. Only its hash is stored. */
  accessToken: string;
  payment: Pick<CreatePaymentResult, 'redirectUrl' | 'formHtml'>;
}

export interface CreateOrderMeta {
  ip: string;
  nowMs?: number;
}

/**
 * Creates an order in one atomic D1 batch:
 *   counter++ → order row (public_no from the counter) → items → integrity assertion
 *   → stock reservations (CHECK reserved_qty <= stock_qty aborts on oversell) → event
 * then starts the payment with the active provider.
 */
export async function createOrder(env: Env, data: CheckoutData, meta: CreateOrderMeta): Promise<CreatedOrder> {
  const db = getDb(env.DB);
  const now = meta.nowMs ?? Date.now();
  const cart = await priceCart(db, data.items);
  const provider = activeProvider(env);

  const orderId = crypto.randomUUID();
  const accessToken = randomToken(32);
  const year = new Date(now).getUTCFullYear();
  const c = customerColumns(data);

  const cols: Record<string, string | number | null> = {
    id: orderId,
    access_token_hash: await sha256Hex(accessToken),
    status: 'pending_payment',
    ...c,
    subtotal_kurus: cart.subtotalKurus,
    shipping_kurus: cart.shippingKurus,
    vat_rate_bp: cart.vatRateBp,
    vat_kurus: cart.vatKurus,
    total_kurus: cart.totalKurus,
    payment_provider: provider.id,
    distance_sales_accepted_at: now,
    kvkk_acknowledged_at: now,
    marketing_consent: data.consents.marketing ? 1 : 0,
    marketing_consent_at: data.consents.marketing ? now : null,
    consent_ip: meta.ip,
    expires_at: now + ORDER_PAYMENT_WINDOW_MS,
    created_at: now,
    updated_at: now,
  };
  const names = Object.keys(cols);
  const D1 = env.DB;

  const statements: D1PreparedStatement[] = [
    D1.prepare(`UPDATE counters SET value = value + 1 WHERE name = 'order'`),
    D1.prepare(
      `INSERT INTO orders (${names.join(', ')}, public_no)
       VALUES (${names.map(() => '?').join(', ')}, 'BDX-' || ? || '-' || printf('%06d', (SELECT value FROM counters WHERE name = 'order')))`,
    ).bind(...Object.values(cols), String(year)),
  ];

  for (const line of cart.lines) {
    statements.push(
      D1.prepare(
        `INSERT INTO order_items (order_id, sku, product_name, variant_name, custom_name, unit_price_kurus, qty, line_total_kurus, stock_mode, preorder_eta_text, reserved)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(orderId, line.sku, line.name, line.variantName, line.customName, line.unitPriceKurus, line.qty, line.lineTotalKurus, line.stockMode, line.preorderEtaText, line.reserve ? 1 : 0),
    );
  }

  // Integrity assertion: if a variant changed between pricing and this batch
  // (price, stock mode, deactivated), re-inserting the existing 'order' counter
  // row violates its PRIMARY KEY and aborts the whole batch. Nothing is written.
  statements.push(
    D1.prepare(
      `INSERT INTO counters (name, value)
       SELECT 'order', 0 WHERE EXISTS (
         SELECT 1 FROM order_items oi JOIN variants v ON v.sku = oi.sku
         WHERE oi.order_id = ?1
           AND (v.active = 0 OR v.stock_mode = 'unavailable' OR v.price_kurus != oi.unit_price_kurus
                OR (oi.reserved = 1 AND v.stock_mode != 'in_stock')
                OR (oi.reserved = 0 AND v.stock_mode = 'in_stock')))`,
    ).bind(orderId),
  );

  for (const line of cart.lines.filter((l) => l.reserve)) {
    statements.push(
      D1.prepare(`UPDATE variants SET reserved_qty = reserved_qty + ?, updated_at = ? WHERE sku = ? AND stock_mode = 'in_stock'`).bind(line.qty, now, line.sku),
    );
  }

  statements.push(
    D1.prepare(`INSERT INTO order_events (order_id, type, from_status, to_status, actor, created_at) VALUES (?, 'status_change', NULL, 'pending_payment', 'customer', ?)`).bind(orderId, now),
  );

  try {
    await D1.batch(statements);
  } catch (err) {
    if (isConstraintError(err, 'variants_reserved_le_stock')) {
      throw conflict('Seçtiğin ürünün stoğu az önce tükendi. Lütfen sepetini kontrol et.', 'out_of_stock');
    }
    if (isConstraintError(err, 'counters.name')) {
      throw conflict('Ürün bilgileri az önce güncellendi. Lütfen sepetini kontrol edip tekrar dene.', 'cart_changed');
    }
    throw err;
  }

  const order = await getOrderById(db, orderId);
  if (!order) throw new Error('order vanished after insert');
  const items = await getOrderItems(db, orderId);
  log.info('order.created', { orderId, publicNo: order.publicNo, total: order.totalKurus, provider: provider.id });

  let payment: CreatePaymentResult;
  try {
    payment = await provider.createPayment(order, items, {
      env,
      siteUrl: env.SITE_URL,
      callbackUrl: `${env.SITE_URL}/api/payments/callback/${provider.id}`,
      buyerIp: meta.ip,
    });
  } catch (error) {
    log.error('payment.create_failed', { orderId, provider: provider.id, error });
    await transitionOrder(env.DB, orderId, 'pending_payment', 'payment_failed', { actor: 'system', note: 'Ödeme başlatılamadı' });
    throw new HttpError(502, 'payment_unavailable', 'Ödeme sayfası şu an açılamıyor. Lütfen birkaç dakika sonra tekrar dene.');
  }
  await env.DB.prepare(`UPDATE orders SET payment_ref = ?, updated_at = ? WHERE id = ?`).bind(payment.providerRef, Date.now(), orderId).run();

  return {
    orderId,
    publicNo: order.publicNo,
    accessToken,
    payment: { ...(payment.redirectUrl ? { redirectUrl: payment.redirectUrl } : {}), ...(payment.formHtml ? { formHtml: payment.formHtml } : {}) },
  };
}

export async function getOrderById(db: Db, id: string): Promise<OrderRow | undefined> {
  return db.query.orders.findFirst({ where: eq(orders.id, id) });
}

export async function getOrderByPublicNo(db: Db, publicNo: string): Promise<OrderRow | undefined> {
  return db.query.orders.findFirst({ where: eq(orders.publicNo, publicNo) });
}

export async function getOrderItems(db: Db, orderId: string): Promise<OrderItemRow[]> {
  return db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(orderItems.id);
}
