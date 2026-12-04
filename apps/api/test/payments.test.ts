import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signMockPayload } from '../src/payments/mock';
import { expireOrders } from '../src/services/cron';
import { retryEmails } from '../src/mail/outbox';
import { BASE, checkoutBody, createOrderOk, mockTurnstile, resetCatalog, orderRow, payWithMock, postCallback, setVariant, variantRow } from './helpers';

beforeEach(async () => {
  await resetCatalog();
  mockTurnstile();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const events = (orderId: string) =>
  env.DB.prepare('SELECT result, signature_valid FROM payment_events WHERE order_id = ? ORDER BY id').bind(orderId).all<{ result: string; signature_valid: number }>();
const emails = (orderId: string) =>
  env.DB.prepare('SELECT type, recipient, status, attempts FROM email_log WHERE order_id = ? ORDER BY type').bind(orderId).all<{ type: string; recipient: string; status: string; attempts: number }>();

describe('mock payment → callback', () => {
  it('marks the order paid, commits the reservation and sends the mails', async () => {
    await setVariant('BDX-BLK-GLD', { stock_mode: 'in_stock', stock_qty: 4, reserved_qty: 0 });
    const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BLK-GLD', qty: 2 }] }));
    expect(await variantRow('BDX-BLK-GLD')).toMatchObject({ stock_qty: 4, reserved_qty: 2 });

    const { callback } = await payWithMock(order.payment.redirectUrl!, 'paid');
    const res = await callback();
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe(`/odeme/sonuc?no=${order.publicNo}`);

    const row = await orderRow(order.orderId);
    expect(row?.status).toBe('paid');
    expect(row?.paid_at).toBeTypeOf('number');
    expect(await variantRow('BDX-BLK-GLD')).toMatchObject({ stock_qty: 2, reserved_qty: 0 });

    // waitUntil delivery is not awaited by SELF.fetch; the retry path proves delivery too.
    await retryEmails(env, Date.now() + 120_000);
    const mails = (await emails(order.orderId)).results;
    expect(mails.map((m) => [m.type, m.recipient, m.status])).toEqual([
      ['admin_new_order', 'admin@bindex.test', 'sent'],
      ['order_confirmation', 'ayse@example.com', 'sent'],
    ]);
  });

  it('processes a repeated callback only once', async () => {
    await setVariant('BDX-BRD-GLD', { stock_mode: 'in_stock', stock_qty: 2, reserved_qty: 0 });
    const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BRD-GLD', qty: 1 }] }));
    const { callback } = await payWithMock(order.payment.redirectUrl!, 'paid');
    const [a, b] = await Promise.all([callback(), callback()]);
    const c = await callback();
    expect([a.status, b.status, c.status]).toEqual([303, 303, 303]);
    expect(await variantRow('BDX-BRD-GLD')).toMatchObject({ stock_qty: 1, reserved_qty: 0 });
    expect((await events(order.orderId)).results.map((e) => e.result).sort()).toEqual(['duplicate', 'duplicate', 'processed']);
    const paidEvents = await env.DB.prepare(`SELECT COUNT(*) AS n FROM order_events WHERE order_id = ? AND to_status = 'paid'`).bind(order.orderId).first<{ n: number }>();
    expect(paidEvents?.n).toBe(1);
    const mailCount = await env.DB.prepare(`SELECT COUNT(*) AS n FROM email_log WHERE order_id = ?`).bind(order.orderId).first<{ n: number }>();
    expect(mailCount?.n).toBe(2);
  });

  it('rejects a tampered signature and changes nothing', async () => {
    const order = await createOrderOk();
    const { payload, signature } = await payWithMock(order.payment.redirectUrl!, 'paid');
    const forged = signature.replace(/^./, (c) => (c === 'a' ? 'b' : 'a'));
    const res = await postCallback(payload, forged);
    expect(res.status).toBe(400);
    expect((await orderRow(order.orderId))?.status).toBe('pending_payment');
    const rejected = await env.DB.prepare(`SELECT result, signature_valid FROM payment_events WHERE signature_valid = 0 ORDER BY id DESC LIMIT 1`).first();
    expect(rejected).toEqual({ result: 'rejected', signature_valid: 0 });
  });

  it('rejects a correctly signed callback with the wrong amount', async () => {
    const order = await createOrderOk();
    const row = await orderRow(order.orderId);
    const signed = await signMockPayload(env.PAYMENT_CALLBACK_SECRET!, {
      orderId: order.orderId,
      providerRef: String(row?.payment_ref),
      status: 'paid',
      amountKurus: 100,
      issuedAt: Date.now(),
    });
    await postCallback(signed.payload, signed.signature);
    expect((await orderRow(order.orderId))?.status).toBe('pending_payment');
    expect((await events(order.orderId)).results).toEqual([{ result: 'rejected', signature_valid: 1 }]);
  });

  it('rejects a callback whose payment reference does not belong to the order', async () => {
    const order = await createOrderOk();
    const signed = await signMockPayload(env.PAYMENT_CALLBACK_SECRET!, {
      orderId: order.orderId,
      providerRef: 'mock_someone_else',
      status: 'paid',
      amountKurus: 349900,
      issuedAt: Date.now(),
    });
    await postCallback(signed.payload, signed.signature);
    expect((await orderRow(order.orderId))?.status).toBe('pending_payment');
  });

  it('releases the reservation when the payment fails', async () => {
    await setVariant('BDX-GRN-GLD', { stock_mode: 'in_stock', stock_qty: 3, reserved_qty: 0 });
    const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-GRN-GLD', qty: 3 }] }));
    expect(await variantRow('BDX-GRN-GLD')).toMatchObject({ reserved_qty: 3 });
    const { callback } = await payWithMock(order.payment.redirectUrl!, 'failed');
    await callback();
    expect((await orderRow(order.orderId))?.status).toBe('payment_failed');
    expect(await variantRow('BDX-GRN-GLD')).toMatchObject({ stock_qty: 3, reserved_qty: 0 });
  });

  it('makes the mock payment page single-use', async () => {
    const order = await createOrderOk();
    await payWithMock(order.payment.redirectUrl!, 'failed');
    const again = await SELF.fetch(`${BASE}${order.payment.redirectUrl}`);
    expect(again.status).toBe(410);
  });
});

describe('expiry cron', () => {
  it('expires unpaid orders after 30 minutes and releases their stock', async () => {
    await setVariant('BDX-GRN-BLK', { stock_mode: 'in_stock', stock_qty: 2, reserved_qty: 0 });
    const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-GRN-BLK', qty: 2 }] }));
    expect(await expireOrders(env, Date.now() + 29 * 60_000)).toBe(0);
    expect(await expireOrders(env, Date.now() + 31 * 60_000)).toBeGreaterThanOrEqual(1);
    expect((await orderRow(order.orderId))?.status).toBe('expired');
    expect(await variantRow('BDX-GRN-BLK')).toMatchObject({ stock_qty: 2, reserved_qty: 0 });
    // Running again changes nothing.
    await expireOrders(env, Date.now() + 31 * 60_000);
    expect(await variantRow('BDX-GRN-BLK')).toMatchObject({ stock_qty: 2, reserved_qty: 0 });
  });

  it('flags a payment that arrives after expiry for the admin instead of reviving the order', async () => {
    const order = await createOrderOk();
    const { callback } = await payWithMock(order.payment.redirectUrl!, 'paid');
    await expireOrders(env, Date.now() + 31 * 60_000);
    await callback();
    expect((await orderRow(order.orderId))?.status).toBe('expired');
    expect((await events(order.orderId)).results.at(-1)?.result).toBe('order_not_pending');
    expect((await emails(order.orderId)).results.map((m) => m.type)).toEqual(['admin_payment_issue']);
  });
});

describe('POST /api/orders/result', () => {
  it('shows the summary only with the access token', async () => {
    const order = await createOrderOk();
    const ok = await SELF.fetch(`${BASE}/api/orders/result`, { method: 'POST', body: JSON.stringify({ publicNo: order.publicNo, token: order.accessToken }) });
    expect(ok.status).toBe(200);
    const body = await ok.json<Record<string, unknown>>();
    expect(body).toMatchObject({ publicNo: order.publicNo, status: 'pending_payment', delivery: { city: 'İstanbul', district: 'Kadıköy' } });
    expect(JSON.stringify(body)).not.toContain('Moda Cad');
    expect(JSON.stringify(body)).not.toContain('ayse@example.com');

    const bad = await SELF.fetch(`${BASE}/api/orders/result`, { method: 'POST', body: JSON.stringify({ publicNo: order.publicNo, token: 'x'.repeat(43) }) });
    expect(bad.status).toBe(404);
  });
});
