import { Hono } from 'hono';
import { notifySchema } from '@bindex/shared';
import type { AppEnv } from '../env';
import { parseOrThrow, readJson } from '../lib/errors';
import { log } from '../lib/log';
import { clientIp } from '../lib/request';
import { verifyTurnstile } from '../lib/turnstile';
import { rateLimit } from '../middleware/rate-limit';

/** "Tell me" about new products. A known address gets the same answer, so nobody can find out who is on the list. */
export const notifyRoutes = new Hono<AppEnv>().post('/', rateLimit('CONTACT_RATE_LIMITER'), async (c) => {
  const data = parseOrThrow(notifySchema, await readJson(c.req.raw));
  await verifyTurnstile(c.env, data.turnstileToken, clientIp(c), 'notify');
  await c.env.DB.prepare(`INSERT INTO subscribers (email, lang) VALUES (?, ?) ON CONFLICT (email) DO NOTHING`).bind(data.email, data.lang).run();
  log.info('notify.received');
  return c.json({ ok: true }, 201);
});
