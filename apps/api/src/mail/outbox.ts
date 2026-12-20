import type { Env } from '../env';
import { getDb } from '../db/client';
import { log } from '../lib/log';
import { getOrderById, getOrderItems } from '../services/orders';
import { renderEmail } from './templates';
import { sendMail } from './transport';
import { EMAIL_TYPES, type EmailType } from './types';

/**
 * E-mail outbox. Rows are written to email_log in the same batch as the order
 * change that causes them (see services/transitions.ts), so a mail can never be
 * "forgotten". Delivery happens afterwards — via ctx.waitUntil right away, and
 * by the cron for retries — and a failure never affects the order flow.
 */

export const MAX_EMAIL_ATTEMPTS = 5;
/** A row stuck in "sending" this long (isolate died mid-send) is retried. */
const STUCK_MS = 10 * 60 * 1000;

interface EmailRow {
  id: number;
  type: string;
  order_id: string | null;
  recipient: string;
  attempts: number;
}

async function deliverRow(env: Env, row: EmailRow): Promise<void> {
  // Claim: only one worker sends a given row at a time.
  const claim = await env.DB.prepare(
    `UPDATE email_log SET status = 'sending', attempts = attempts + 1, updated_at = ?
     WHERE id = ? AND status IN ('pending', 'failed') AND attempts < ?`,
  )
    .bind(Date.now(), row.id, MAX_EMAIL_ATTEMPTS)
    .run();
  if (claim.meta.changes !== 1) return;

  try {
    if (!(EMAIL_TYPES as readonly string[]).includes(row.type)) throw new Error(`unknown email type ${row.type}`);
    if (!row.order_id) throw new Error('email without order');
    const db = getDb(env.DB);
    const order = await getOrderById(db, row.order_id);
    if (!order) throw new Error('order not found');
    const adminUrl = (env.ADMIN_URL || env.SITE_URL).replace(/\/+$/, '');
    const rendered = renderEmail(row.type as EmailType, { order, items: await getOrderItems(db, order.id), siteUrl: env.SITE_URL, adminUrl });
    const sent = await sendMail(env, { ...rendered, to: row.recipient, idempotencyKey: `bindex-email-${row.id}` });
    await env.DB.prepare(`UPDATE email_log SET status = 'sent', subject = ?, provider_message_id = ?, last_error = NULL, updated_at = ? WHERE id = ?`)
      .bind(rendered.subject, sent.providerMessageId, Date.now(), row.id)
      .run();
    log.info('email.sent', { type: row.type, orderId: row.order_id, emailId: row.id });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    await env.DB.prepare(`UPDATE email_log SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?`).bind(message, Date.now(), row.id).run();
    log.error('email.failed', { type: row.type, orderId: row.order_id, emailId: row.id, attempt: row.attempts + 1, error: message });
  }
}

/** Sends every pending mail of one order. Never throws. */
export async function deliverOrderEmails(env: Env, orderId: string): Promise<void> {
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, type, order_id, recipient, attempts FROM email_log WHERE order_id = ? AND status IN ('pending', 'failed') AND attempts < ? ORDER BY id`,
    )
      .bind(orderId, MAX_EMAIL_ATTEMPTS)
      .all<EmailRow>();
    for (const row of results) await deliverRow(env, row);
  } catch (error) {
    log.error('email.outbox_failed', { orderId, error });
  }
}

/**
 * Cron: retries failed mails with a growing back-off (2, 4, 6, 8 minutes) up to
 * MAX_EMAIL_ATTEMPTS, sends pending rows nobody picked up and rescues stuck ones.
 */
export async function retryEmails(env: Env, now = Date.now(), limit = 50): Promise<number> {
  await env.DB.prepare(`UPDATE email_log SET status = 'failed', last_error = 'interrupted', updated_at = ? WHERE status = 'sending' AND updated_at < ?`)
    .bind(now, now - STUCK_MS)
    .run();
  const { results } = await env.DB.prepare(
    `SELECT id, type, order_id, recipient, attempts FROM email_log
     WHERE attempts < ?1
       AND ((status = 'pending' AND updated_at < ?2 - 60000)
         OR (status = 'failed' AND updated_at < ?2 - attempts * 120000))
     ORDER BY id LIMIT ?3`,
  )
    .bind(MAX_EMAIL_ATTEMPTS, now, limit)
    .all<EmailRow>();
  for (const row of results) await deliverRow(env, row);
  return results.length;
}
