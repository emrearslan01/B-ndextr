import type { Env } from '../env';
import { log } from '../lib/log';
import { retryEmails } from '../mail/outbox';
import { transitionOrder } from './transitions';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

/** pending_payment orders past their payment window → expired, reservations released. */
export async function expireOrders(env: Env, now = Date.now(), limit = 100): Promise<number> {
  const { results } = await env.DB.prepare(`SELECT id FROM orders WHERE status = 'pending_payment' AND expires_at < ? ORDER BY expires_at LIMIT ?`)
    .bind(now, limit)
    .all<{ id: string }>();
  let expired = 0;
  for (const { id } of results) {
    const { applied } = await transitionOrder(env.DB, id, 'pending_payment', 'expired', { actor: 'cron', note: 'Ödeme süresi doldu' });
    if (applied) expired++;
  }
  return expired;
}

export async function cleanup(env: Env, now = Date.now()): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM idempotency_keys WHERE created_at < ?`).bind(now - IDEMPOTENCY_TTL_MS),
    env.DB.prepare(`DELETE FROM payment_sessions WHERE expires_at < ?`).bind(now - IDEMPOTENCY_TTL_MS),
  ]);
}

/** Runs every 10 minutes (wrangler.toml [triggers]). Each job is isolated: one failing never stops the others. */
export async function runScheduled(env: Env, now = Date.now()): Promise<void> {
  const jobs: Array<[string, () => Promise<unknown>]> = [
    ['expire_orders', () => expireOrders(env, now)],
    ['retry_emails', () => retryEmails(env, now)],
    ['cleanup', () => cleanup(env, now)],
  ];
  for (const [name, job] of jobs) {
    try {
      const result = await job();
      log.info('cron.job', { job: name, result: typeof result === 'number' ? result : 'ok' });
    } catch (error) {
      log.error('cron.job_failed', { job: name, error });
    }
  }
}
