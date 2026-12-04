import { assertTransition, type OrderStatus } from '@bindex/shared';
import type { EmailType } from '../mail/types';

/**
 * Order status changes as one atomic D1 batch:
 *
 *   1. stock effect   (commit / release / restock the order's reserved lines)
 *   2. status update  (guarded: WHERE status = <from>)
 *   3. order_events   (one row per status reached — states are never revisited)
 *   4. email outbox   (email_log rows; delivered after the batch, retried by cron)
 *
 * Every statement after the first is guarded so that it only takes effect when
 * this batch actually performed the transition. Re-running the same transition
 * (duplicate callback, overlapping cron runs) is therefore a no-op.
 */

export type StockEffect = 'commit' | 'release' | 'restock' | 'none';

const STOCK_EFFECTS: Partial<Record<string, StockEffect>> = {
  'pending_payment>paid': 'commit', // reservation becomes a sale
  'pending_payment>payment_failed': 'release',
  'pending_payment>expired': 'release',
  'paid>cancelled': 'restock', // sold but not shipped: back on the shelf
  'preparing>cancelled': 'restock',
};

/** Columns a transition may set besides status. Keys are SQL column names (never user input). */
export type TransitionColumn =
  | 'paid_at'
  | 'payment_ref'
  | 'carrier_id'
  | 'carrier_name'
  | 'tracking_number'
  | 'tracking_url'
  | 'shipped_at'
  | 'delivered_at'
  | 'cancelled_at'
  | 'refunded_at'
  | 'refunded_kurus';

export interface TransitionOptions {
  actor: string;
  note?: string;
  set?: Partial<Record<TransitionColumn, string | number | null>>;
  /** Extra guard: the order must carry this payment reference (payment callbacks). */
  paymentRef?: string;
  emails?: Array<{ type: EmailType; to: 'customer' | 'admin' }>;
  adminEmail?: string;
  /** Overrides the default stock effect of this transition (e.g. restocking a returned order). */
  stockEffect?: StockEffect;
}

export interface TransitionResult {
  applied: boolean;
}

const COLUMN = /^[a-z_]+$/;

function stockStatement(db: D1Database, effect: StockEffect, orderId: string, guard: { sql: string; params: unknown[] }): D1PreparedStatement | null {
  if (effect === 'none') return null;
  const qty = `(SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id = ?1 AND oi.sku = variants.sku AND oi.reserved = 1)`;
  const set =
    effect === 'commit'
      ? `stock_qty = stock_qty - ${qty}, reserved_qty = reserved_qty - ${qty}`
      : effect === 'release'
        ? `reserved_qty = reserved_qty - ${qty}`
        : `stock_qty = stock_qty + ${qty}`;
  return db
    .prepare(
      `UPDATE variants SET ${set}, updated_at = (unixepoch('subsec') * 1000)
       WHERE sku IN (SELECT sku FROM order_items WHERE order_id = ?1 AND reserved = 1)
         AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND ${guard.sql})`,
    )
    .bind(orderId, ...guard.params);
}

/**
 * Builds the statements for a transition. Exposed separately so other batches
 * (e.g. order creation) can include them.
 */
export function transitionStatements(
  db: D1Database,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  opts: TransitionOptions,
): { statements: D1PreparedStatement[]; updateIndex: number } {
  assertTransition(from, to);

  // Guard used by statements that run BEFORE the status update.
  // Parameters are numbered from ?2 because ?1 is the order id.
  const beforeParams: unknown[] = [from];
  let beforeSql = 'status = ?2';
  if (opts.paymentRef !== undefined) {
    beforeSql += ' AND payment_ref = ?3';
    beforeParams.push(opts.paymentRef);
  }

  const statements: D1PreparedStatement[] = [];
  const stock = stockStatement(db, opts.stockEffect ?? STOCK_EFFECTS[`${from}>${to}`] ?? 'none', orderId, { sql: beforeSql, params: beforeParams });
  if (stock) statements.push(stock);

  const sets: string[] = ['status = ?', "updated_at = (unixepoch('subsec') * 1000)"];
  const setParams: unknown[] = [to];
  for (const [col, value] of Object.entries(opts.set ?? {})) {
    if (!COLUMN.test(col)) throw new Error(`invalid column ${col}`);
    sets.push(`${col} = ?`);
    setParams.push(value);
  }
  const where = ['id = ?', 'status = ?'];
  const whereParams: unknown[] = [orderId, from];
  if (opts.paymentRef !== undefined) {
    where.push('payment_ref = ?');
    whereParams.push(opts.paymentRef);
  }
  const updateIndex = statements.length;
  statements.push(db.prepare(`UPDATE orders SET ${sets.join(', ')} WHERE ${where.join(' AND ')}`).bind(...setParams, ...whereParams));

  // After the update: "the order is now <to>" and "no event for <to> yet" ⇒ we did it.
  statements.push(
    db
      .prepare(
        `INSERT INTO order_events (order_id, type, from_status, to_status, actor, note)
         SELECT ?1, 'status_change', ?2, ?3, ?4, ?5
         WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = ?3)
           AND NOT EXISTS (SELECT 1 FROM order_events WHERE order_id = ?1 AND to_status = ?3)`,
      )
      .bind(orderId, from, to, opts.actor, opts.note ?? null),
  );

  for (const email of opts.emails ?? []) {
    const recipient = email.to === 'customer' ? '(SELECT email FROM orders WHERE id = ?1)' : '?4';
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO email_log (type, order_id, recipient, status)
           SELECT ?2, ?1, ${recipient}, 'pending'
           WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = ?3)`,
        )
        .bind(...(email.to === 'customer' ? [orderId, email.type, to] : [orderId, email.type, to, opts.adminEmail ?? ''])),
    );
  }

  return { statements, updateIndex };
}

/** Runs a transition. `applied` is false when the order was no longer in `from` (someone else won). */
export async function transitionOrder(
  db: D1Database,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  opts: TransitionOptions,
): Promise<TransitionResult> {
  const { statements, updateIndex } = transitionStatements(db, orderId, from, to, opts);
  const results = await db.batch(statements);
  return { applied: (results[updateIndex]?.meta.changes ?? 0) === 1 };
}
