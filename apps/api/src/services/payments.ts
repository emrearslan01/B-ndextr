import { isOrderStatus } from '@bindex/shared';
import type { Env } from '../env';
import { getDb } from '../db/client';
import { log } from '../lib/log';
import { CallbackSignatureError, type PaymentProvider, type VerifiedCallback } from '../payments/provider';
import { getOrderById } from './orders';
import { transitionOrder } from './transitions';

export type CallbackResult = 'processed' | 'duplicate' | 'rejected' | 'order_not_pending';

export interface CallbackOutcome {
  result: CallbackResult;
  status: 'paid' | 'failed' | null;
  orderId: string | null;
  publicNo: string | null;
}

const MAX_RAW = 16_000;

async function recordEvent(
  env: Env,
  provider: string,
  cb: Partial<VerifiedCallback>,
  signatureValid: boolean,
  result: CallbackResult,
  detail: string | null,
  raw: unknown,
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO payment_events (provider, order_id, provider_ref, status, amount_kurus, signature_valid, result, detail, raw)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(provider, cb.orderId ?? null, cb.providerRef ?? null, cb.status ?? null, cb.amountKurus ?? null, signatureValid ? 1 : 0, result, detail, JSON.stringify(raw ?? null).slice(0, MAX_RAW))
    .run();
}

/**
 * Handles a payment provider callback:
 *   1. signature (provider adapter) — invalid ⇒ rejected, nothing changes
 *   2. order exists, belongs to this provider, payment reference and amount match
 *   3. idempotent transition pending_payment → paid | payment_failed
 *      (stock commit / release, event, e-mail outbox in the same batch)
 * Every callback is stored in payment_events with its raw payload.
 */
export async function processPaymentCallback(env: Env, provider: PaymentProvider, request: Request): Promise<CallbackOutcome> {
  const ctx = { env, siteUrl: env.SITE_URL, callbackUrl: `${env.SITE_URL}/api/payments/callback/${provider.id}`, buyerIp: '' };
  let cb: VerifiedCallback;
  try {
    cb = await provider.verifyCallback(request, ctx);
  } catch (err) {
    if (err instanceof CallbackSignatureError) {
      log.warn('payment.callback_signature_invalid', { provider: provider.id, reason: err.message });
      await recordEvent(env, provider.id, {}, false, 'rejected', err.message, err.raw);
      return { result: 'rejected', status: null, orderId: null, publicNo: null };
    }
    throw err;
  }

  const db = getDb(env.DB);
  const order = await getOrderById(db, cb.orderId);
  const reject = async (detail: string): Promise<CallbackOutcome> => {
    log.error('payment.callback_rejected', { provider: provider.id, orderId: cb.orderId, detail });
    await recordEvent(env, provider.id, cb, true, 'rejected', detail, cb.raw);
    return { result: 'rejected', status: cb.status, orderId: order?.id ?? null, publicNo: order?.publicNo ?? null };
  };
  if (!order) return reject('unknown order');
  if (order.paymentProvider !== provider.id) return reject('provider mismatch');
  if (order.paymentRef !== cb.providerRef) return reject('payment reference mismatch');
  if (cb.status === 'paid' && cb.amountKurus !== order.totalKurus) return reject(`amount mismatch: got ${cb.amountKurus}, expected ${order.totalKurus}`);

  const base = { orderId: order.id, publicNo: order.publicNo, status: cb.status };
  const from = isOrderStatus(order.status) ? order.status : 'pending_payment';
  const target = cb.status === 'paid' ? 'paid' : 'payment_failed';

  // The order was already decided. Same outcome again ⇒ duplicate; otherwise (e.g.
  // paid after the order expired) money and order disagree — an admin must act.
  const alreadyDecided = async (current: string): Promise<CallbackOutcome> => {
    const paidLater = ['paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded'];
    const duplicate = target === 'paid' ? paidLater.includes(current) : current === 'payment_failed';
    const result: CallbackResult = duplicate ? 'duplicate' : 'order_not_pending';
    await recordEvent(env, provider.id, cb, true, result, `order status ${current}`, cb.raw);
    if (!duplicate && cb.status === 'paid') {
      await env.DB.prepare(`INSERT OR IGNORE INTO email_log (type, order_id, recipient, status) VALUES ('admin_payment_issue', ?, ?, 'pending')`)
        .bind(order.id, env.ADMIN_NOTIFY_EMAIL)
        .run();
      log.error('payment.paid_but_not_pending', { orderId: order.id, publicNo: order.publicNo, status: current });
    }
    return { ...base, result };
  };
  if (from !== 'pending_payment') return alreadyDecided(from);

  const now = Date.now();
  const { applied } = await transitionOrder(env.DB, order.id, 'pending_payment', target, {
    actor: `payment:${provider.id}`,
    paymentRef: cb.providerRef,
    ...(target === 'paid'
      ? {
          set: { paid_at: now },
          emails: [
            { type: 'order_confirmation', to: 'customer' },
            { type: 'admin_new_order', to: 'admin' },
          ],
          adminEmail: env.ADMIN_NOTIFY_EMAIL,
        }
      : { note: 'Ödeme sağlayıcısı ödemeyi reddetti' }),
  });

  if (!applied) {
    // Lost a race with a concurrent callback or the expiry cron: decide from the current state.
    const current = await getOrderById(db, order.id);
    return alreadyDecided(current?.status ?? 'unknown');
  }
  await recordEvent(env, provider.id, cb, true, 'processed', null, cb.raw);
  log.info('payment.callback', { orderId: order.id, publicNo: order.publicNo, status: cb.status, result: 'processed' });
  return { ...base, result: 'processed' };
}
