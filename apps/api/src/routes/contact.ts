import { Hono } from 'hono';
import { contactMessageSchema } from '@bindex/shared';
import type { AppEnv } from '../env';
import { parseOrThrow, readJson } from '../lib/errors';
import { log } from '../lib/log';
import { clientIp } from '../lib/request';
import { verifyTurnstile } from '../lib/turnstile';
import { rateLimit } from '../middleware/rate-limit';

/** Contact form. Order: rate limit → Zod → Turnstile → store. Messages are read in /admin/mesajlar. */
export const contactRoutes = new Hono<AppEnv>().post('/', rateLimit('CONTACT_RATE_LIMITER'), async (c) => {
  const data = parseOrThrow(contactMessageSchema, await readJson(c.req.raw));
  await verifyTurnstile(c.env, data.turnstileToken, clientIp(c), 'contact');
  const row = await c.env.DB.prepare(`INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?) RETURNING id`)
    .bind(data.name, data.email, data.subject, data.message)
    .first<{ id: number }>();
  log.info('contact.received', { messageId: row?.id });
  return c.json({ ok: true }, 201);
});
