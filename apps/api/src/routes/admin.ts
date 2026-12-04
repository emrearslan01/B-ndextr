import { Hono } from 'hono';
import { z } from 'zod';
import { orderListQuerySchema, refundSchema, settingsSchema, shipmentSchema, skuSchema, statusChangeSchema, variantUpdateSchema } from '@bindex/shared';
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

const idParam = z.uuid('Geçersiz sipariş kimliği.');
const noteSchema = z.object({ note: z.string().trim().min(1, 'Not boş olamaz.').max(500, 'Not en fazla 500 karakter.') });
const cancelSchema = z.object({ note: z.string().trim().max(500).optional() });
const emailListSchema = z.object({
  status: z.enum(['pending', 'sending', 'sent', 'failed']).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

/** Every route here is behind adminAuth (Cloudflare Access JWT). */
export const adminRoutes = new Hono<AppEnv>()
  .use('*', adminAuth)
  .get('/me', (c) => c.json({ email: c.get('adminEmail') }))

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

  .get('/messages', async (c) => {
    const page = parseOrThrow(z.coerce.number().int().min(1).default(1), c.req.query('page'));
    const { results } = await c.env.DB.prepare(`SELECT id, name, email, subject, message, created_at AS createdAt FROM contact_messages ORDER BY id DESC LIMIT 50 OFFSET ?`)
      .bind((page - 1) * 50)
      .all();
    return c.json({ items: results, page });
  })

  .post('/emails/:id/retry', async (c) => {
    const id = parseOrThrow(z.coerce.number().int().positive(), c.req.param('id'));
    const orderId = await requeueEmail(c.env, id);
    if (orderId) c.executionCtx.waitUntil(deliverOrderEmails(c.env, orderId));
    return c.json({ ok: true });
  });
