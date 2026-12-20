import { Hono } from 'hono';
import { checkoutSchema, orderResultSchema, quoteRequestSchema, trackOrderSchema } from '@bindex/shared';
import type { AppEnv } from '../env';
import { getDb } from '../db/client';
import { HttpError, notFound, parseOrThrow, readJson } from '../lib/errors';
import { canonicalJson, sha256Hex, timingSafeEqual } from '../lib/crypto';
import { clientIp } from '../lib/request';
import { verifyTurnstile } from '../lib/turnstile';
import { rateLimit } from '../middleware/rate-limit';
import { priceCart, toQuoteResponse } from '../services/checkout';
import { claimKey, releaseKey, storeResponse } from '../services/idempotency';
import { createOrder, getOrderByPublicNo, getOrderItems } from '../services/orders';
import { customerSummary } from '../services/order-view';

const NOT_FOUND = 'Bu sipariş numarası ve e-posta ile eşleşen bir sipariş bulunamadı.';

export const checkoutRoutes = new Hono<AppEnv>().post('/quote', async (c) => {
  const { items } = parseOrThrow(quoteRequestSchema, await readJson(c.req.raw));
  return c.json(toQuoteResponse(await priceCart(getDb(c.env.DB), items)));
});

export const orderRoutes = new Hono<AppEnv>()
  /**
   * Create an order. Order of checks: rate limit → idempotency → Zod → Turnstile
   * → stock/price (server-side) → reservation → payment start.
   */
  .post('/', rateLimit('ORDER_RATE_LIMITER'), async (c) => {
    const key = c.req.header('Idempotency-Key');
    if (!key) throw new HttpError(400, 'idempotency_key_required', 'İstek anahtarı eksik. Sayfayı yenileyip tekrar dene.');

    const body = await readJson(c.req.raw);
    const { turnstileToken: _t, ...hashed } = (body ?? {}) as Record<string, unknown>;
    const claim = await claimKey(c.env.DB, 'order', key, await sha256Hex(canonicalJson(hashed)));
    if (claim.kind === 'replay') return c.body(claim.body, claim.status as 201, { 'Content-Type': 'application/json' });

    try {
      const data = parseOrThrow(checkoutSchema, body);
      const ip = clientIp(c);
      await verifyTurnstile(c.env, data.turnstileToken, ip, 'checkout');
      const order = await createOrder(c.env, data, { ip });
      const response = { publicNo: order.publicNo, accessToken: order.accessToken, payment: order.payment };
      await storeResponse(c.env.DB, 'order', key, 201, response);
      return c.json(response, 201);
    } catch (err) {
      // Nothing was created: let the customer fix the problem and retry with the same key.
      await releaseKey(c.env.DB, 'order', key);
      throw err;
    }
  })

  /** Result page: the buyer proves ownership with the one-time token returned at creation. */
  .post('/result', async (c) => {
    const { publicNo, token } = parseOrThrow(orderResultSchema, await readJson(c.req.raw));
    const db = getDb(c.env.DB);
    const order = await getOrderByPublicNo(db, publicNo);
    const ok = order !== undefined && timingSafeEqual(order.accessTokenHash, await sha256Hex(token));
    if (!order || !ok) throw notFound('Sipariş bulunamadı.');
    return c.json(await customerSummary(db, order, await getOrderItems(db, order.id)));
  })

  /** Order tracking: public number AND e-mail must both match. Same answer for either mismatch. */
  .post('/track', rateLimit('TRACK_RATE_LIMITER'), async (c) => {
    const { publicNo, email } = parseOrThrow(trackOrderSchema, await readJson(c.req.raw));
    const db = getDb(c.env.DB);
    const order = await getOrderByPublicNo(db, publicNo);
    const emailOk = timingSafeEqual(await sha256Hex(order?.email ?? ''), await sha256Hex(email));
    if (!order || !emailOk) throw notFound(NOT_FOUND);
    return c.json(await customerSummary(db, order, await getOrderItems(db, order.id)));
  });
