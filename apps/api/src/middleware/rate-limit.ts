import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env';
import { tooManyRequests } from '../lib/errors';
import { clientIp } from '../lib/request';
import { sha256Hex } from '../lib/crypto';

type LimiterName = 'ORDER_RATE_LIMITER' | 'TRACK_RATE_LIMITER' | 'CONTACT_RATE_LIMITER' | 'VOTE_RATE_LIMITER';

/**
 * Cloudflare Rate Limiting binding, keyed by a hash of the client IP (the raw IP
 * is never stored or logged). Limits are configured in wrangler.toml.
 */
export function rateLimit(name: LimiterName): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const limiter = (c.env as Env)[name];
    const key = `${name}:${(await sha256Hex(clientIp(c))).slice(0, 32)}`;
    const { success } = await limiter.limit({ key });
    if (!success) throw tooManyRequests();
    await next();
  };
}
