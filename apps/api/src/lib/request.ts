import type { Context } from 'hono';
import type { AppEnv } from '../env';

/** Client IP as seen by Cloudflare. Only used for rate limiting and consent records — never logged. */
export function clientIp(c: Context<AppEnv>): string {
  return c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ?? '0.0.0.0';
}

export const nowMs = (): number => Date.now();
