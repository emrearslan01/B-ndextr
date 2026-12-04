import {
  ORDER_STATUS_LABELS,
  canTransition,
  isOrderStatus,
  nextStatuses,
  type OrderStatus,
  type orderListQuerySchema,
  type variantUpdateSchema,
} from '@bindex/shared';
import type { z } from 'zod';
import { and, asc, count, desc, eq, like, or, sql, type SQL } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb, isConstraintError, type Db } from '../db/client';
import { emailLog, orderEvents, orders, paymentEvents, variants, type OrderRow } from '../db/schema';
import { HttpError, conflict, notFound } from '../lib/errors';
import { log } from '../lib/log';
import { providerById } from '../payments/registry';
import { claimKey, releaseKey, storeResponse } from './idempotency';
import { getOrderById, getOrderItems } from './orders';
import { getSettings } from './settings';
import { transitionOrder, type TransitionOptions } from './transitions';

/**
 * Admin operations. Every state change goes through transitionOrder (state
 * machine + guarded batch), and every one records `admin:<email>` as the actor.
 */

const actor = (email: string) => `admin:${email}`;
const STALE = 'Sipariş bu arada değişmiş. Sayfayı yenileyip tekrar dene.';

function statusOf(order: OrderRow): OrderStatus {
  if (!isOrderStatus(order.status)) throw new HttpError(500, 'invalid_status', 'Siparişin durumu tanınmıyor.');
  return order.status;
}

async function loadOrder(db: Db, id: string): Promise<OrderRow> {
  const order = await getOrderById(db, id);
  if (!order) throw notFound('Sipariş bulunamadı.');
  return order;
}

function requireTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    throw conflict(`Bu sipariş "${ORDER_STATUS_LABELS[from]}" durumunda; "${ORDER_STATUS_LABELS[to]}" yapılamaz.`, 'invalid_transition');
  }
}

async function run(db: D1Database, order: OrderRow, to: OrderStatus, opts: TransitionOptions): Promise<void> {
  const from = statusOf(order);
  requireTransition(from, to);
  const { applied } = await transitionOrder(db, order.id, from, to, opts);
  if (!applied) throw conflict(STALE, 'stale_order');
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export async function listOrders(db: Db, q: z.output<typeof orderListQuerySchema>) {
  const conds: SQL[] = [];
  if (q.status) conds.push(eq(orders.status, q.status));
  if (q.q) {
    const term = `%${q.q.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
    const esc = (col: Parameters<typeof like>[0]) => sql`${col} LIKE ${term} ESCAPE '\\'`;
    conds.push(or(esc(orders.publicNo), esc(orders.email), esc(orders.lastName), esc(orders.firstName), esc(orders.phone))!);
  }
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: orders.id,
        publicNo: orders.publicNo,
        status: orders.status,
        firstName: orders.firstName,
        lastName: orders.lastName,
        email: orders.email,
        city: orders.shipCity,
        totalKurus: orders.totalKurus,
        createdAt: orders.createdAt,
        // Qualified on purpose: an unqualified "id" inside the subquery would bind to order_items.id.
        itemCount: sql<number>`(SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi WHERE oi.order_id = "orders"."id")`,
      })
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: count() }).from(orders).where(where),
  ]);
  return {
    items: rows.map((r) => ({ ...r, statusLabel: isOrderStatus(r.status) ? ORDER_STATUS_LABELS[r.status] : r.status })),
    total: total?.n ?? 0,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function orderDetail(db: Db, id: string) {
  const order = await loadOrder(db, id);
  const [items, events, payments, emails, settings] = await Promise.all([
    getOrderItems(db, id),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
    db
      .select({
        id: paymentEvents.id,
        provider: paymentEvents.provider,
        providerRef: paymentEvents.providerRef,
        status: paymentEvents.status,
        amountKurus: paymentEvents.amountKurus,
        signatureValid: paymentEvents.signatureValid,
        result: paymentEvents.result,
        detail: paymentEvents.detail,
        createdAt: paymentEvents.createdAt,
      })
      .from(paymentEvents)
      .where(eq(paymentEvents.orderId, id))
      .orderBy(asc(paymentEvents.id)),
    db.select().from(emailLog).where(eq(emailLog.orderId, id)).orderBy(asc(emailLog.id)),
    getSettings(db),
  ]);
  const status = statusOf(order);
  const { accessTokenHash: _h, ...safe } = order;
  return {
    order: { ...safe, statusLabel: ORDER_STATUS_LABELS[status] },
    items,
    events,
    payments,
    emails,
    nextStatuses: nextStatuses(status),
    carriers: settings.carriers,
  };
}

/** preparing / delivered. Shipping, cancelling and refunding have their own endpoints (they need data). */
export async function setStatus(env: Env, id: string, to: OrderStatus, note: string | undefined, email: string): Promise<void> {
  if (to === 'shipped') throw new HttpError(400, 'use_shipment', 'Kargoya vermek için kargo firması ve takip numarası girin.');
  if (to === 'refunded') throw new HttpError(400, 'use_refund', 'İade için iade tutarını girin.');
  if (to === 'cancelled') return cancelOrder(env, id, note, email);
  if (to !== 'preparing' && to !== 'delivered') throw new HttpError(400, 'not_admin_status', 'Bu durum elle seçilemez.');
  const order = await loadOrder(getDb(env.DB), id);
  await run(env.DB, order, to, {
    actor: actor(email),
    ...(note ? { note } : {}),
    ...(to === 'delivered' ? { set: { delivered_at: Date.now() } } : {}),
  });
}

export async function shipOrder(env: Env, id: string, input: { carrierId: string; trackingNumber: string }, email: string): Promise<void> {
  const db = getDb(env.DB);
  const [order, settings] = await Promise.all([loadOrder(db, id), getSettings(db)]);
  const carrier = settings.carriers.find((c) => c.id === input.carrierId);
  if (!carrier) throw new HttpError(422, 'validation_error', 'Kargo firması bulunamadı.', { carrierId: 'Listeden bir kargo firması seçin.' });
  await run(env.DB, order, 'shipped', {
    actor: actor(email),
    note: `${carrier.name} · ${input.trackingNumber}`,
    set: {
      carrier_id: carrier.id,
      carrier_name: carrier.name,
      tracking_number: input.trackingNumber,
      tracking_url: carrier.trackingUrlTemplate.replace('{trackingNumber}', encodeURIComponent(input.trackingNumber)),
      shipped_at: Date.now(),
    },
    emails: [{ type: 'order_shipped', to: 'customer' }],
  });
}

/** Cancels a paid order (stock goes back on the shelf). The money is returned with refundOrder. */
export async function cancelOrder(env: Env, id: string, note: string | undefined, email: string): Promise<void> {
  const order = await loadOrder(getDb(env.DB), id);
  await run(env.DB, order, 'cancelled', {
    actor: actor(email),
    ...(note ? { note } : {}),
    set: { cancelled_at: Date.now() },
    emails: [{ type: 'order_cancelled', to: 'customer' }],
  });
}

/**
 * Refunds an order through its payment provider, then marks it refunded:
 *   - cancelled: stock was already put back when it was cancelled;
 *   - delivered: a return (withdrawal right / defect); `restock` puts the
 *     returned items back on the shelf.
 * A per-order claim makes sure two clicks (or two admins) never refund twice.
 */
export async function refundOrder(
  env: Env,
  id: string,
  input: { amountKurus: number; note?: string | undefined; restock?: boolean | undefined },
  email: string,
): Promise<{ refundRef: string }> {
  const db = getDb(env.DB);
  const order = await loadOrder(db, id);
  const from = statusOf(order);
  requireTransition(from, 'refunded');
  const restock = from === 'delivered' && input.restock === true;
  // Only stock-tracked lines (reserved = 1) go back into stock; pre-order lines never left it.
  const restockUnits = restock
    ? ((await env.DB.prepare(`SELECT COALESCE(SUM(qty), 0) AS n FROM order_items WHERE order_id = ? AND reserved = 1`).bind(order.id).first<{ n: number }>())?.n ?? 0)
    : 0;
  if (input.amountKurus > order.totalKurus) {
    throw new HttpError(422, 'validation_error', 'İade tutarı sipariş tutarını aşamaz.', { amountKurus: 'İade tutarı sipariş tutarını aşamaz.' });
  }
  const provider = providerById(order.paymentProvider);
  if (!provider) throw new HttpError(503, 'provider_unavailable', 'Bu siparişin ödeme sağlayıcısı şu an kullanılamıyor.');

  const key = `refund-${order.id}`;
  const claim = await claimKey(env.DB, 'refund', key, String(input.amountKurus));
  if (claim.kind === 'replay') throw conflict('Bu sipariş için iade zaten yapıldı.', 'already_refunded');

  let refundRef: string;
  try {
    ({ refundRef } = await provider.refund(order, input.amountKurus, {
      env,
      siteUrl: env.SITE_URL,
      callbackUrl: `${env.SITE_URL}/api/payments/callback/${provider.id}`,
      buyerIp: '',
    }));
  } catch (error) {
    await releaseKey(env.DB, 'refund', key);
    log.error('refund.failed', { orderId: order.id, provider: provider.id, error });
    throw new HttpError(502, 'refund_failed', 'Ödeme sağlayıcısı iadeyi kabul etmedi. Sağlayıcı panelini kontrol edip tekrar dene.');
  }
  // The money has moved: from here on the claim is never released.
  await storeResponse(env.DB, 'refund', key, 200, { refundRef });
  const { applied } = await transitionOrder(env.DB, order.id, from, 'refunded', {
    actor: actor(email),
    stockEffect: restock ? 'restock' : 'none',
    note: [
      `İade ${input.amountKurus} kuruş`,
      `ref ${refundRef}`,
      from === 'delivered' ? (restockUnits > 0 ? `${restockUnits} adet stoğa eklendi` : 'stok değişmedi') : null,
      input.note,
    ]
      .filter(Boolean)
      .join(' · '),
    set: { refunded_kurus: input.amountKurus, refunded_at: Date.now() },
    emails: [{ type: 'order_refunded', to: 'customer' }],
  });
  if (!applied) log.error('refund.status_not_updated', { orderId: order.id, providerRef: refundRef });
  return { refundRef };
}

/** Free-text note on the order timeline. */
export async function addNote(env: Env, id: string, note: string, email: string): Promise<void> {
  const order = await loadOrder(getDb(env.DB), id);
  await env.DB.prepare(`INSERT INTO order_events (order_id, type, actor, note) VALUES (?, 'note', ?, ?)`).bind(order.id, actor(email), note).run();
}

// ---------------------------------------------------------------------------
// Catalogue & settings
// ---------------------------------------------------------------------------

export async function listVariants(db: Db) {
  return db.select().from(variants).orderBy(asc(variants.sortOrder));
}

export async function updateVariant(db: Db, sku: string, input: z.output<typeof variantUpdateSchema>, email: string) {
  try {
    const updated = await db
      .update(variants)
      .set({ ...input, updatedAt: Date.now() })
      .where(eq(variants.sku, sku))
      .returning();
    if (!updated[0]) throw notFound('Ürün varyantı bulunamadı.');
    log.info('admin.variant_updated', { sku, adminActor: actor(email) });
    return updated[0];
  } catch (error) {
    if (isConstraintError(error)) {
      throw new HttpError(409, 'stock_below_reserved', 'Stok, ödemesi beklenen siparişlerde ayrılmış adetten az olamaz.', {
        stockQty: 'Stok, ayrılmış adetten az olamaz.',
      });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// E-mail log
// ---------------------------------------------------------------------------

export async function listEmails(db: Db, status: string | undefined, page: number, pageSize = 50) {
  const where = status ? eq(emailLog.status, status) : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: emailLog.id,
        type: emailLog.type,
        orderId: emailLog.orderId,
        publicNo: orders.publicNo,
        recipient: emailLog.recipient,
        status: emailLog.status,
        attempts: emailLog.attempts,
        lastError: emailLog.lastError,
        subject: emailLog.subject,
        createdAt: emailLog.createdAt,
        updatedAt: emailLog.updatedAt,
      })
      .from(emailLog)
      .leftJoin(orders, eq(orders.id, emailLog.orderId))
      .where(where)
      .orderBy(desc(emailLog.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ n: count() }).from(emailLog).where(where),
  ]);
  return { items: rows, total: total?.n ?? 0, page, pageSize };
}

/** Puts a failed mail back in the queue with a fresh attempt budget. */
export async function requeueEmail(env: Env, id: number): Promise<string | null> {
  const row = await env.DB.prepare(
    `UPDATE email_log SET status = 'pending', attempts = 0, last_error = NULL, updated_at = ? WHERE id = ? AND status = 'failed' RETURNING order_id`,
  )
    .bind(Date.now(), id)
    .first<{ order_id: string | null }>();
  if (!row) throw conflict('Yalnızca başarısız e-postalar yeniden gönderilebilir.', 'email_not_failed');
  return row.order_id;
}
