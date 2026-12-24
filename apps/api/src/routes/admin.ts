import { Hono } from 'hono';
import { z } from 'zod';
import { ORDER_STATUSES, contentUpdateSchema, orderListQuerySchema, refundSchema, settingsSchema, shipmentSchema, skuSchema, statusChangeSchema, variantUpdateSchema } from '@bindex/shared';
import type { AppEnv } from '../env';
import { getDb } from '../db/client';
import { parseOrThrow, readJson } from '../lib/errors';
import { adminAuth } from '../middleware/admin-auth';
import { deliverOrderEmails } from '../mail/outbox';
import {
  addNote,
  cancelOrder,
  listEmails,
  listOrders,
  listVariants,
  orderDetail,
  refundOrder,
  requeueEmail,
  setStatus,
  shipOrder,
  updateVariant,
} from '../services/admin';
import { getSettings, saveSettings } from '../services/settings';
import { adminContent, saveContent } from '../services/content';
import { dashboardStats, ordersCsv, subscribersCsv } from '../services/dashboard';

const idParam = z.uuid('Geçersiz sipariş kimliği.');
const noteSchema = z.object({ note: z.string().trim().min(1, 'Not boş olamaz.').max(500, 'Not en fazla 500 karakter.') });
const cancelSchema = z.object({ note: z.string().trim().max(500).optional() });
const csvQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  from: z.coerce.number().int().positive().optional(),
  to: z.coerce.number().int().positive().optional(),
});
const messageListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  open: z.enum(['1', '0']).optional(),
});
const emailListSchema = z.object({
  status: z.enum(['pending', 'sending', 'sent', 'failed']).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

/** Every route here is behind adminAuth (Cloudflare Access JWT). */
export const adminRoutes = new Hono<AppEnv>()
  .use('*', adminAuth)
  .get('/me', (c) => c.json({ email: c.get('adminEmail') }))

  .get('/stats', async (c) => c.json(await dashboardStats(c.env.DB)))

  // Registered before /orders/:id so "orders.csv" is never read as an id.
  .get('/orders.csv', async (c) => {
    const csv = await ordersCsv(c.env.DB, parseOrThrow(csvQuerySchema, c.req.query()));
    const stamp = new Date().toISOString().slice(0, 10);
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bindex-siparisler-${stamp}.csv"` });
  })

  .get('/orders', async (c) => c.json(await listOrders(getDb(c.env.DB), parseOrThrow(orderListQuerySchema, c.req.query()))))

  .get('/orders/:id', async (c) => c.json(await orderDetail(getDb(c.env.DB), parseOrThrow(idParam, c.req.param('id')))))

  .post('/orders/:id/status', async (c) => {
    const id = parseOrThrow(idParam, c.req.param('id'));
    const { to, note } = parseOrThrow(statusChangeSchema, await readJson(c.req.raw));
    await setStatus(c.env, id, to, note, c.get('adminEmail'));
    c.executionCtx.waitUntil(deliverOrderEmails(c.env, id));
    return c.json(await orderDetail(getDb(c.env.DB), id));
  })

  .post('/orders/:id/shipment', async (c) => {
    const id = parseOrThrow(idParam, c.req.param('id'));
    await shipOrder(c.env, id, parseOrThrow(shipmentSchema, await readJson(c.req.raw)), c.get('adminEmail'));
    c.executionCtx.waitUntil(deliverOrderEmails(c.env, id));
    return c.json(await orderDetail(getDb(c.env.DB), id));
  })

  .post('/orders/:id/cancel', async (c) => {
    const id = parseOrThrow(idParam, c.req.param('id'));
    const { note } = parseOrThrow(cancelSchema, await readJson(c.req.raw));
    await cancelOrder(c.env, id, note, c.get('adminEmail'));
    c.executionCtx.waitUntil(deliverOrderEmails(c.env, id));
    return c.json(await orderDetail(getDb(c.env.DB), id));
  })

  .post('/orders/:id/refund', async (c) => {
    const id = parseOrThrow(idParam, c.req.param('id'));
    await refundOrder(c.env, id, parseOrThrow(refundSchema, await readJson(c.req.raw)), c.get('adminEmail'));
    c.executionCtx.waitUntil(deliverOrderEmails(c.env, id));
    return c.json(await orderDetail(getDb(c.env.DB), id));
  })

  .post('/orders/:id/notes', async (c) => {
    const id = parseOrThrow(idParam, c.req.param('id'));
    await addNote(c.env, id, parseOrThrow(noteSchema, await readJson(c.req.raw)).note, c.get('adminEmail'));
    return c.json(await orderDetail(getDb(c.env.DB), id));
  })

  .get('/variants', async (c) => c.json({ items: await listVariants(getDb(c.env.DB)) }))

  .patch('/variants/:sku', async (c) => {
    const sku = parseOrThrow(skuSchema, c.req.param('sku'));
    const input = parseOrThrow(variantUpdateSchema, await readJson(c.req.raw));
    return c.json(await updateVariant(getDb(c.env.DB), sku, input, c.get('adminEmail')));
  })

  .get('/settings', async (c) => c.json(await getSettings(getDb(c.env.DB))))

  .put('/settings', async (c) => {
    const db = getDb(c.env.DB);
    await saveSettings(db, parseOrThrow(settingsSchema, await readJson(c.req.raw)), c.get('adminEmail'));
    return c.json(await getSettings(db));
  })

  .get('/emails', async (c) => {
    const { status, page } = parseOrThrow(emailListSchema, c.req.query());
    return c.json(await listEmails(getDb(c.env.DB), status, page));
  })

  .get('/subscribers.csv', async (c) =>
    c.body(await subscribersCsv(c.env.DB), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="bindex-haber-listesi.csv"' }),
  )

  .get('/messages', async (c) => {
    const { page, open } = parseOrThrow(messageListSchema, c.req.query());
    const filter = open === '1' ? 'WHERE handled_at IS NULL' : open === '0' ? 'WHERE handled_at IS NOT NULL' : '';
    const [list, total] = await c.env.DB.batch<Record<string, unknown>>([
      c.env.DB.prepare(
        `SELECT id, name, email, subject, message, created_at AS createdAt, handled_at AS handledAt, handled_by AS handledBy
           FROM contact_messages ${filter} ORDER BY id DESC LIMIT 50 OFFSET ?`,
      ).bind((page - 1) * 50),
      c.env.DB.prepare(`SELECT COUNT(*) AS n FROM contact_messages ${filter}`),
    ]);
    return c.json({ items: list?.results ?? [], page, pageSize: 50, total: Number(total?.results[0]?.n ?? 0) });
  })

  .post('/messages/:id/handled', async (c) => {
    const id = parseOrThrow(z.coerce.number().int().positive(), c.req.param('id'));
    const { handled } = parseOrThrow(z.object({ handled: z.boolean() }), await readJson(c.req.raw));
    const res = await c.env.DB.prepare(`UPDATE contact_messages SET handled_at = ?, handled_by = ? WHERE id = ?`)
      .bind(handled ? Date.now() : null, handled ? c.get('adminEmail') : null, id)
      .run();
    if (!res.meta.changes) return c.json({ error: { code: 'not_found', message: 'Mesaj bulunamadı.' } }, 404);
    return c.json({ ok: true });
  })

  .get('/content', async (c) => c.json({ items: await adminContent(c.env.DB) }))

  .put('/content', async (c) => {
    const values = parseOrThrow(contentUpdateSchema, await readJson(c.req.raw));
    await saveContent(c.env.DB, values, c.get('adminEmail'));
    return c.json({ items: await adminContent(c.env.DB) });
  })

  .post('/emails/:id/retry', async (c) => {
    const id = parseOrThrow(z.coerce.number().int().positive(), c.req.param('id'));
    const orderId = await requeueEmail(c.env, id);
    if (orderId) c.executionCtx.waitUntil(deliverOrderEmails(c.env, orderId));
    return c.json({ ok: true });
  });
