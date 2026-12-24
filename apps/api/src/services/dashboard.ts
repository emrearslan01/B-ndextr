import { ORDER_STATUS_LABELS, isOrderStatus } from '@bindex/shared';

/** Statuses that count as money actually taken. */
const PAID_STATUSES = `('paid','preparing','shipped','delivered')`;
/** A variant at or below this many sellable units is shown as "low stock". */
export const LOW_STOCK_THRESHOLD = 5;
const DAY = 24 * 60 * 60 * 1000;

/** Start of the current day in Europe/Istanbul (UTC+3, no DST) as epoch ms. */
export function istanbulDayStart(now: number): number {
  const offset = 3 * 60 * 60 * 1000;
  return Math.floor((now + offset) / DAY) * DAY - offset;
}

export async function dashboardStats(db: D1Database, now = Date.now()) {
  const today = istanbulDayStart(now);
  const since30 = now - 30 * DAY;
  const res = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(total_kurus), 0) AS kurus FROM orders WHERE paid_at >= ? AND status IN ${PAID_STATUSES}`).bind(today),
    db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE status IN ('paid','preparing')`),
    db.prepare(
      `SELECT COALESCE(SUM(status IN ${PAID_STATUSES}), 0) AS n, COALESCE(SUM(total_kurus - refunded_kurus), 0) AS kurus
         FROM orders WHERE paid_at >= ? AND status IN ('paid','preparing','shipped','delivered','refunded')`,
    ).bind(since30),
    db.prepare(`SELECT status, COUNT(*) AS n FROM orders GROUP BY status`),
    db.prepare(
      `SELECT sku, color_name AS colorName, pull_name AS pullName, stock_qty AS stockQty, reserved_qty AS reservedQty, stock_mode AS stockMode
         FROM variants WHERE active = 1 AND stock_mode = 'in_stock' AND stock_qty - reserved_qty <= ? ORDER BY stock_qty - reserved_qty, sort_order`,
    ).bind(LOW_STOCK_THRESHOLD),
    db.prepare(`SELECT COUNT(*) AS n FROM email_log WHERE status = 'failed'`),
    db.prepare(`SELECT COUNT(*) AS n FROM contact_messages WHERE handled_at IS NULL`),
    db.prepare(
      `SELECT (paid_at + 10800000) / 86400000 AS day, COUNT(*) AS n, COALESCE(SUM(total_kurus), 0) AS kurus
         FROM orders WHERE paid_at >= ? AND status IN ${PAID_STATUSES} GROUP BY day ORDER BY day`,
    ).bind(today - 13 * DAY),
  ]);
  const rows = <T>(i: number) => (res[i]?.results ?? []) as T[];
  const first = <T>(i: number) => rows<T>(i)[0] as T;
  const n = (i: number) => Number(first<{ n: number }>(i)?.n ?? 0);
  const days = new Map(rows<{ day: number; n: number; kurus: number }>(7).map((d) => [d.day, d]));
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const start = today - (13 - i) * DAY;
    const d = days.get(Math.floor((start + 3 * 60 * 60 * 1000) / DAY));
    return { date: new Date(start + 3 * 60 * 60 * 1000).toISOString().slice(0, 10), orders: d?.n ?? 0, kurus: d?.kurus ?? 0 };
  });
  return {
    today: first<{ n: number; kurus: number }>(0),
    awaitingShipment: n(1),
    last30: first<{ n: number; kurus: number }>(2),
    byStatus: rows<{ status: string; n: number }>(3).map((r) => ({
      status: r.status,
      label: isOrderStatus(r.status) ? ORDER_STATUS_LABELS[r.status] : r.status,
      count: r.n,
    })),
    lowStock: rows(4),
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    failedEmails: n(5),
    openMessages: n(6),
    last14,
  };
}

/** RFC 4180 field; also defuses spreadsheet formula injection (=, +, -, @). */
export function csvField(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const kurusText = (k: number) => (k / 100).toFixed(2).replace('.', ',');
const isoTr = (ms: number | null) => (ms ? new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ') : '');

/** Orders as CSV (semicolon separated, Excel-TR friendly, with BOM). */
/** Addresses that asked to hear about new products, newest first. */
export async function subscribersCsv(db: D1Database): Promise<string> {
  const { results } = await db.prepare('SELECT email, lang, created_at FROM subscribers ORDER BY created_at DESC').all<{ email: string; lang: string; created_at: number }>();
  const lines = results.map((r) => [r.email, r.lang, isoTr(r.created_at)].map(csvField).join(';'));
  return '\uFEFF' + ['E-posta;Dil;Onay tarihi', ...lines].join('\r\n') + '\r\n';
}

export async function ordersCsv(db: D1Database, opts: { status?: string; from?: number; to?: number }) {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (opts.status) (where.push('o.status = ?'), binds.push(opts.status));
  if (opts.from) (where.push('o.created_at >= ?'), binds.push(opts.from));
  if (opts.to) (where.push('o.created_at < ?'), binds.push(opts.to));
  const { results } = await db
    .prepare(
      `SELECT o.public_no, o.status, o.created_at, o.paid_at, o.first_name, o.last_name, o.email, o.phone,
              o.ship_city, o.ship_district, o.ship_address, o.billing_type, o.billing_company, o.billing_tax_office, o.billing_tax_number,
              o.subtotal_kurus, o.shipping_kurus, o.vat_kurus, o.total_kurus, o.refunded_kurus, o.carrier_name, o.tracking_number,
              (SELECT GROUP_CONCAT(qty || 'x ' || variant_name || COALESCE(' · İsim: ' || custom_name, ''), ' | ') FROM order_items WHERE order_id = o.id) AS items
         FROM orders o ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.created_at DESC LIMIT 5000`,
    )
    .bind(...binds)
    .all<Record<string, string | number | null>>();
  const header = ['Sipariş No', 'Durum', 'Oluşturma', 'Ödeme', 'Ad', 'Soyad', 'E-posta', 'Telefon', 'İl', 'İlçe', 'Adres', 'Fatura Tipi', 'Firma', 'Vergi Dairesi', 'Vergi No', 'Ara Toplam', 'Kargo', 'KDV', 'Toplam', 'İade', 'Kargo Firması', 'Takip No', 'Ürünler'];
  const lines = results.map((r) => {
    const st = String(r.status);
    return [
      r.public_no, isOrderStatus(st) ? ORDER_STATUS_LABELS[st] : st, isoTr(r.created_at as number), isoTr(r.paid_at as number | null),
      r.first_name, r.last_name, r.email, r.phone, r.ship_city, r.ship_district, r.ship_address,
      r.billing_type === 'corporate' ? 'Kurumsal' : 'Bireysel', r.billing_company, r.billing_tax_office, r.billing_tax_number,
      kurusText(r.subtotal_kurus as number), kurusText(r.shipping_kurus as number), kurusText(r.vat_kurus as number),
      kurusText(r.total_kurus as number), kurusText(r.refunded_kurus as number), r.carrier_name, r.tracking_number, r.items,
    ].map(csvField).join(';');
  });
  return '﻿' + [header.map(csvField).join(';'), ...lines].join('\r\n') + '\r\n';
}
