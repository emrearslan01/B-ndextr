import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE, checkoutBody, createOrderOk, mockTurnstile, resetCatalog, newKey, orderRow, postOrder, setVariant, variantRow } from './helpers';

beforeEach(async () => {
  await resetCatalog();
  mockTurnstile();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/orders', () => {
  it('creates a pending order priced by the server, ignoring client prices', async () => {
    const body = { ...checkoutBody(), items: [{ sku: 'BDX-BRD-GLD', qty: 2, priceKurus: 1 }], totalKurus: 1 };
    const order = await createOrderOk(body);
    expect(order.publicNo).toMatch(/^BDX-\d{4}-\d{6}$/);
    expect(order.accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(order.payment.redirectUrl).toMatch(/^\/api\/payments\/mock\//);

    const row = await orderRow(order.orderId);
    expect(row).toMatchObject({ status: 'pending_payment', subtotal_kurus: 699800, total_kurus: 699800, vat_rate_bp: 2000, vat_kurus: 116633 });
    expect(row?.email).toBe('ayse@example.com');
    expect(row?.phone).toBe('+905321234567');
    expect(row?.consent_ip).toMatch(/^10./);
    expect(row?.access_token_hash).not.toBe(order.accessToken);
    const events = await env.DB.prepare('SELECT to_status, actor FROM order_events WHERE order_id = ?').bind(order.orderId).all();
    expect(events.results).toEqual([{ to_status: 'pending_payment', actor: 'customer' }]);
  });

  it('numbers orders sequentially', async () => {
    const a = await createOrderOk();
    const b = await createOrderOk();
    expect(Number(b.publicNo.slice(-6))).toBe(Number(a.publicNo.slice(-6)) + 1);
  });

  it('returns Turkish field errors from Zod', async () => {
    const res = await postOrder({ ...checkoutBody(), contact: { firstName: '', lastName: 'X', email: 'nope', phone: '123' } });
    expect(res.status).toBe(422);
    const body = await res.json<{ error: { fields: Record<string, string> } }>();
    expect(body.error.fields['contact.firstName']).toBe('Ad zorunlu.');
    expect(body.error.fields['contact.email']).toMatch(/e-posta/);
    expect(body.error.fields['contact.phone']).toMatch(/cep telefonu/);
  });

  it('rejects a failed Turnstile challenge', async () => {
    vi.restoreAllMocks();
    mockTurnstile(false);
    const res = await postOrder(checkoutBody());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'turnstile_failed' } });
  });

  it('requires an Idempotency-Key and replays the stored response for a retry', async () => {
    const missing = await SELF.fetch(`${BASE}/api/orders`, { method: 'POST', body: JSON.stringify(checkoutBody()) });
    expect(missing.status).toBe(400);

    const key = newKey();
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders').first<{ n: number }>();
    const first = await postOrder(checkoutBody(), key);
    const second = await postOrder({ ...checkoutBody(), turnstileToken: 'another-token' }, key);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(await second.json()).toEqual(await first.json());
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders').first<{ n: number }>();
    expect(count!.n - before!.n).toBe(1);

    const reused = await postOrder({ ...checkoutBody(), items: [{ sku: 'BDX-GRN-BLK', qty: 1 }] }, key);
    expect(reused.status).toBe(422);
  });

  it('refuses unavailable variants with a field error on the cart line', async () => {
    await setVariant('BDX-GRN-GLD', { stock_mode: 'unavailable' });
    const res = await postOrder(checkoutBody({ items: [{ sku: 'BDX-GRN-GLD', qty: 1 }] }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'cart_changed', fields: { 'items.0': expect.stringMatching(/satışta değil/) } } });
  });
});

describe('stock reservation', () => {
  it('reserves in_stock units and does not touch preorder variants', async () => {
    await setVariant('BDX-BLK-BLK', { stock_mode: 'in_stock', stock_qty: 5 });
    await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BLK-BLK', qty: 2 }, { sku: 'BDX-BLK-GLD', qty: 1 }] }));
    expect(await variantRow('BDX-BLK-BLK')).toMatchObject({ stock_qty: 5, reserved_qty: 2 });
    expect(await variantRow('BDX-BLK-GLD')).toMatchObject({ stock_qty: 0, reserved_qty: 0 });
  });

  it('never oversells when orders race for the last units', async () => {
    await setVariant('BDX-BRD-BLK', { stock_mode: 'in_stock', stock_qty: 3 });
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => postOrder(checkoutBody({ items: [{ sku: 'BDX-BRD-BLK', qty: 1 }] }), newKey(), `198.51.100.${i + 1}`)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(3);
    expect(statuses.filter((s) => s === 409)).toHaveLength(3);
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 3, reserved_qty: 3 });
  });

  it('rejects a quantity above the free stock', async () => {
    await setVariant('BDX-GRN-BLK', { stock_mode: 'in_stock', stock_qty: 1 });
    const res = await postOrder(checkoutBody({ items: [{ sku: 'BDX-GRN-BLK', qty: 2 }] }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { fields: { 'items.0': 'Bu üründen stokta yalnızca 1 adet kaldı.' } } });
  });

  it('counts lines with different names against the same stock', async () => {
    await setVariant('BDX-GRN-BLK', { stock_mode: 'in_stock', stock_qty: 2 });
    const line = (customName: string, qty: number) => ({ sku: 'BDX-GRN-BLK', qty, customName });
    expect((await postOrder(checkoutBody({ items: [line('AYŞE', 2), line('ALİ', 1)] }))).status).toBe(409);
    await createOrderOk(checkoutBody({ items: [line('AYŞE', 1), line('ALİ', 1)] }));
    expect(await variantRow('BDX-GRN-BLK')).toMatchObject({ reserved_qty: 2 });
  });
});

describe('name on the cover', () => {
  it('is stored with the order line', async () => {
    const { orderId } = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BLK-GLD', qty: 1, customName: 'AYŞE' }, { sku: 'BDX-BLK-GLD', qty: 1 }] }));
    const { results } = await env.DB.prepare('SELECT custom_name FROM order_items WHERE order_id = ? ORDER BY id').bind(orderId).all();
    expect(results).toEqual([{ custom_name: 'AYŞE' }, { custom_name: null }]);
  });

  it('is refused when it cannot be printed', async () => {
    expect((await postOrder(checkoutBody({ items: [{ sku: 'BDX-BLK-GLD', qty: 1, customName: '<b>x</b>' }] }))).status).toBe(422);
  });
});

describe('POST /api/checkout/quote', () => {
  it('prices the cart with shipping rules from settings', async () => {
    await env.DB.prepare(`UPDATE settings SET value = '9900' WHERE key = 'shippingFeeKurus'`).run();
    await env.DB.prepare(`UPDATE settings SET value = '500000' WHERE key = 'freeShippingThresholdKurus'`).run();
    const quote = async (qty: number) =>
      (await SELF.fetch(`${BASE}/api/checkout/quote`, { method: 'POST', body: JSON.stringify({ items: [{ sku: 'BDX-BLK-GLD', qty }] }) })).json<{
        shippingKurus: number;
        totalKurus: number;
        lines: Array<{ preorderEtaText: string | null }>;
      }>();
    expect(await quote(1)).toMatchObject({ shippingKurus: 9900, totalKurus: 359800 });
    const two = await quote(2);
    expect(two).toMatchObject({ shippingKurus: 0, totalKurus: 699800 });
    expect(two.lines[0]?.preorderEtaText).toBeTruthy();
  });
});

describe('rate limiting', () => {
  it('limits order attempts per IP', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await postOrder({ items: [] }, newKey(), '192.0.2.99')).status);
    expect(statuses).toContain(429);
    expect(statuses.slice(0, 10).every((s) => s === 422)).toBe(true);
  });
});
