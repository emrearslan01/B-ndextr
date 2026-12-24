import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { randomToken } from './lib/crypto';
import { onError } from './lib/on-error';
import { securityHeaders } from './middleware/security-headers';
import { voteRoutes } from './routes/votes';

/** Counts per key in the memory of this isolate: Pages has no rate limiting binding. */
export function memoryLimiter(limit: number, periodMs: number, now: () => number = Date.now): RateLimit {
  let hits = new Map<string, number>();
  let since = now();
  return {
    async limit({ key }) {
      if (now() - since >= periodMs) {
        hits = new Map();
        since = now();
      }
      const n = (hits.get(key) ?? 0) + 1;
      hits.set(key, n);
      return { success: n <= limit };
    },
  };
}

const app = new Hono<AppEnv>();
app.use('*', async (c, next) => {
  c.set('requestId', c.req.header('CF-Ray') ?? randomToken(8));
  await next();
});
app.use('*', securityHeaders);
app.route('/api/votes', voteRoutes);
app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Bulunamadı.' } }, 404));
app.onError(onError);

const VOTE_RATE_LIMITER = memoryLimiter(12, 60_000);

/**
 * The only part of the API behind the showcase build: votes on the home page.
 * apps/web/integrations/showcase.ts puts it next to the pages; its database holds votes and nothing else.
 */
export default {
  fetch: (req, env, ctx) => app.fetch(req, { ...env, VOTE_RATE_LIMITER }, ctx),
} satisfies ExportedHandler<Env>;
