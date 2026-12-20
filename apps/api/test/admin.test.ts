import { env, SELF } from 'cloudflare:test';
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminBypassEnabled, type Env } from '../src/env';
import { adminHostAllowed } from '../src/middleware/admin-auth';
import { BASE, checkoutBody, createOrderOk, orderRow, payWithMock, resetCatalog, setVariant, variantRow } from './helpers';

const TEAM = 'https://bindex-test.cloudflareaccess.com';
const AUD = 'test-aud';
let key: CryptoKey;
let otherKey: CryptoKey;
let jwks: unknown;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256', { extractable: true });
  key = pair.privateKey;
  const publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  jwks = { keys: [publicJwk] };
  otherKey = (await generateKeyPair('RS256')).privateKey;
});

function mockNetwork() {
  const real = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url === `${TEAM}/cdn-cgi/access/certs`) return Response.json(jwks);
    if (url.startsWith('https://challenges.cloudflare.com/turnstile/')) return Response.json({ success: true, action: 'checkout' });
    return real(input, init);
  });
}

async function token(opts: { email?: string; aud?: string; iss?: string; signWith?: CryptoKey; expired?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email: opts.email ?? 'Yonetici@Bindex.test' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(opts.iss ?? TEAM)
    .setAudience(opts.aud ?? AUD)
    .setIssuedAt(now - 60)
    .setExpirationTime(opts.expired ? now - 120 : now + 600)
    .sign(opts.signWith ?? key);
}

async function admin(path: string, init: RequestInit & { jwt?: string | null } = {}) {
  const headers = new Headers(init.headers);
  const jwt = init.jwt === undefined ? await token() : init.jwt;
  if (jwt) headers.set('Cf-Access-Jwt-Assertion', jwt);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return SELF.fetch(`${BASE}/api/admin${path}`, { ...init, headers });
}
const post = (path: string, body: unknown) => admin(path, { method: 'POST', body: JSON.stringify(body) });

beforeEach(async () => {
  await resetCatalog();
  mockNetwork();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

async function paidOrder(qty = 2) {
  await setVariant('BDX-BRD-BLK', { stock_mode: 'in_stock', stock_qty: 5, reserved_qty: 0 });
  const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BRD-BLK', qty }] }));
  const { callback } = await payWithMock(order.payment.redirectUrl!, 'paid');
  await callback();
  return order;
}

describe('Cloudflare Access verification', () => {
  it('rejects requests without a token', async () => {
    const res = await admin('/me', { jwt: null });
    expect(res.status).toBe(401);
  });

  it.each([
    ['wrong audience', { aud: 'other-app' }],
    ['wrong issuer', { iss: 'https://evil.cloudflareaccess.com' }],
    ['foreign signing key', { foreign: true }],
    ['expired token', { expired: true }],
  ])('rejects a token with %s', async (_label, opts) => {
    const jwt = 'foreign' in opts ? await token({ signWith: otherKey }) : await token(opts as Parameters<typeof token>[0]);
    expect((await admin('/me', { jwt })).status).toBe(401);
  });

  it('accepts a valid token and uses its e-mail as the admin identity', async () => {
    const res = await admin('/me');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: 'yonetici@bindex.test' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('refuses cross-origin and non-JSON writes', async () => {
    const order = await createOrderOk();
    const cross = await admin(`/orders/${order.orderId}/notes`, { method: 'POST', body: JSON.stringify({ note: 'x' }), headers: { Origin: 'https://evil.example' } });
    expect(cross.status).toBe(403);
    const form = await admin(`/orders/${order.orderId}/notes`, { method: 'POST', body: 'note=x', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    expect(form.status).toBe(415);
  });

  it('never allows the bypass in production', () => {
    const base = { DEV_ADMIN_BYPASS: 'true' } as Env;
    expect(adminBypassEnabled({ ...base, ENVIRONMENT: 'production' })).toBe(false);
    expect(adminBypassEnabled({ ...base, ENVIRONMENT: 'development' })).toBe(true);
    expect(adminBypassEnabled({ ...base, DEV_ADMIN_BYPASS: '1', ENVIRONMENT: 'development' })).toBe(false);
  });
});

describe('admin order workflow', () => {
  it('lists, searches and paginates orders', async () => {
    const order = await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-BRD-BLK', qty: 3 }] }));
    const res = await admin(`/orders?q=${order.publicNo}`);
    const body = await res.json<{ items: Array<{ publicNo: string; statusLabel: string; itemCount: number }>; total: number }>();
    expect(body.total).toBe(1);
    expect(body.items[0]).toMatchObject({ publicNo: order.publicNo, statusLabel: 'Ödeme bekleniyor', itemCount: 3 });
    expect((await admin('/orders?status=nope')).status).toBe(422);
  });

  it('prepares, ships with a tracking link and e-mails the customer', async () => {
    const order = await paidOrder();
    expect((await post(`/orders/${order.orderId}/shipment`, { carrierId: 'yurtici', trackingNumber: 'YK123' })).status).toBe(409); // must be preparing first
    expect((await post(`/orders/${order.orderId}/status`, { to: 'preparing' })).status).toBe(200);
    const res = await post(`/orders/${order.orderId}/shipment`, { carrierId: 'yurtici', trackingNumber: 'YK123' });
    expect(res.status).toBe(200);
    const detail = await res.json<{ order: Record<string, unknown>; events: Array<{ toStatus: string; actor: string }>; emails: Array<{ type: string }> }>();
    expect(detail.order).toMatchObject({ status: 'shipped', carrierName: 'Yurtiçi Kargo', trackingNumber: 'YK123' });
    expect(detail.order['trackingUrl']).toBe('https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=YK123');
    expect(detail.order).not.toHaveProperty('accessTokenHash');
    expect(detail.events.find((e) => e.toStatus === 'shipped')?.actor).toBe('admin:yonetici@bindex.test');
    expect(detail.emails.map((e) => e.type)).toContain('order_shipped');

    expect((await post(`/orders/${order.orderId}/status`, { to: 'delivered' })).status).toBe(200);
    expect((await orderRow(order.orderId))?.['status']).toBe('delivered');
    expect((await post(`/orders/${order.orderId}/status`, { to: 'preparing' })).status).toBe(409);
  });

  it('cancels a paid order back into stock and refunds it exactly once', async () => {
    const order = await paidOrder(2);
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 3, reserved_qty: 0 });

    expect((await post(`/orders/${order.orderId}/refund`, { amountKurus: 100 })).status).toBe(409); // not cancelled yet
    expect((await post(`/orders/${order.orderId}/cancel`, { note: 'Müşteri istedi' })).status).toBe(200);
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 5, reserved_qty: 0 });

    const total = (await orderRow(order.orderId))!['total_kurus'] as number;
    expect((await post(`/orders/${order.orderId}/refund`, { amountKurus: total + 1 })).status).toBe(422);
    const [a, b] = await Promise.all([
      post(`/orders/${order.orderId}/refund`, { amountKurus: total }),
      post(`/orders/${order.orderId}/refund`, { amountKurus: total }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await orderRow(order.orderId)).toMatchObject({ status: 'refunded', refunded_kurus: total });
    const mails = await env.DB.prepare(`SELECT type FROM email_log WHERE order_id = ? ORDER BY id`).bind(order.orderId).all<{ type: string }>();
    expect(mails.results.map((m) => m.type)).toEqual(expect.arrayContaining(['order_cancelled', 'order_refunded']));
  });

  async function deliveredOrder(qty = 2) {
    const order = await paidOrder(qty);
    expect((await post(`/orders/${order.orderId}/status`, { to: 'preparing' })).status).toBe(200);
    expect((await post(`/orders/${order.orderId}/shipment`, { carrierId: 'yurtici', trackingNumber: 'YK123' })).status).toBe(200);
    const total = (await orderRow(order.orderId))!['total_kurus'] as number;
    expect((await post(`/orders/${order.orderId}/refund`, { amountKurus: total })).status).toBe(409); // shipped: not yet
    expect((await post(`/orders/${order.orderId}/status`, { to: 'delivered' })).status).toBe(200);
    return { ...order, total };
  }

  it('refunds a delivered order (returned goods) exactly once and puts them back into stock', async () => {
    const order = await deliveredOrder(2);
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 3, reserved_qty: 0 });
    expect((await post(`/orders/${order.orderId}/refund`, { amountKurus: order.total + 1, restock: true })).status).toBe(422);
    const [a, b] = await Promise.all([
      post(`/orders/${order.orderId}/refund`, { amountKurus: order.total, restock: true }),
      post(`/orders/${order.orderId}/refund`, { amountKurus: order.total, restock: true }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await orderRow(order.orderId)).toMatchObject({ status: 'refunded', refunded_kurus: order.total });
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 5, reserved_qty: 0 });
    const ev = await env.DB.prepare(`SELECT from_status, to_status, note FROM order_events WHERE order_id = ? AND to_status = 'refunded'`)
      .bind(order.orderId).all<{ from_status: string; to_status: string; note: string }>();
    expect(ev.results).toHaveLength(1);
    expect(ev.results[0]).toMatchObject({ from_status: 'delivered' });
    expect(ev.results[0]!.note).toContain('2 adet stoğa eklendi');
    const mails = await env.DB.prepare(`SELECT type FROM email_log WHERE order_id = ?`).bind(order.orderId).all<{ type: string }>();
    expect(mails.results.filter((m) => m.type === 'order_refunded')).toHaveLength(1);
  });

  it('refunds a delivered order without touching stock when asked (partial amount)', async () => {
    const order = await deliveredOrder(2);
    const res = await post(`/orders/${order.orderId}/refund`, { amountKurus: 1000, note: 'Kusurlu ürün' });
    expect(res.status).toBe(200);
    expect(await orderRow(order.orderId)).toMatchObject({ status: 'refunded', refunded_kurus: 1000 });
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 3, reserved_qty: 0 });
    const ev = await env.DB.prepare(`SELECT note FROM order_events WHERE order_id = ? AND to_status = 'refunded'`).bind(order.orderId).first<{ note: string }>();
    expect(ev?.note).toContain('stok değişmedi');
  });

  it('ignores restock for a cancelled order (stock already went back on cancel)', async () => {
    const order = await paidOrder(2);
    expect((await post(`/orders/${order.orderId}/cancel`, {})).status).toBe(200);
    const total = (await orderRow(order.orderId))!['total_kurus'] as number;
    expect((await post(`/orders/${order.orderId}/refund`, { amountKurus: total, restock: true })).status).toBe(200);
    expect(await variantRow('BDX-BRD-BLK')).toMatchObject({ stock_qty: 5, reserved_qty: 0 });
  });

  it('only lets shipping happen through the shipment endpoint', async () => {
    const order = await paidOrder();
    expect((await post(`/orders/${order.orderId}/status`, { to: 'shipped' })).status).toBe(400);
  });
});

describe('catalogue and settings', () => {
  it('updates a variant and refuses stock below reserved units', async () => {
    await setVariant('BDX-GRN-GLD', { stock_mode: 'in_stock', stock_qty: 5, reserved_qty: 0 });
    await createOrderOk(checkoutBody({ items: [{ sku: 'BDX-GRN-GLD', qty: 3 }] }));
    const update = (stockQty: number) =>
      admin('/variants/BDX-GRN-GLD', { method: 'PATCH', body: JSON.stringify({ priceKurus: 379900, stockQty, stockMode: 'in_stock', preorderEtaText: null, active: true }) });
    const low = await update(2);
    expect(low.status).toBe(409);
    expect((await low.json<{ error: { fields: Record<string, string> } }>()).error.fields['stockQty']).toBeTruthy();
    expect((await update(10)).status).toBe(200);
    const pub = await SELF.fetch(`${BASE}/api/products`).then((r) => r.json<{ product: { variants: Array<{ sku: string; priceKurus: number }> } }>());
    expect(pub.product.variants.find((v) => v.sku === 'BDX-GRN-GLD')?.priceKurus).toBe(379900);
  });

  it('validates and saves settings atomically', async () => {
    const current = await admin('/settings').then((r) => r.json<Record<string, unknown>>());
    const bad = await admin('/settings', { method: 'PUT', body: JSON.stringify({ ...current, vatRateBp: -1 }) });
    expect(bad.status).toBe(422);
    const ok = await admin('/settings', { method: 'PUT', body: JSON.stringify({ ...current, shippingFeeKurus: 9900, freeShippingThresholdKurus: 500000 }) });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ shippingFeeKurus: 9900, freeShippingThresholdKurus: 500000 });
    const row = await env.DB.prepare(`SELECT updated_by FROM settings WHERE key = 'shippingFeeKurus'`).first<{ updated_by: string }>();
    expect(row?.updated_by).toBe('yonetici@bindex.test');
  });

  it('shows the e-mail log', async () => {
    await paidOrder();
    const res = await admin('/emails');
    const body = await res.json<{ items: Array<{ type: string; publicNo: string }> }>();
    expect(body.items.some((i) => i.type === 'order_confirmation')).toBe(true);
  });
});

describe('separate admin panel', () => {
  it('accepts writes from an ADMIN_ORIGINS origin', async () => {
    const order = await createOrderOk();
    const res = await admin(`/orders/${order.orderId}/notes`, { method: 'POST', body: JSON.stringify({ note: 'panelden' }), headers: { Origin: 'http://admin.test' } });
    expect(res.status).toBe(200);
  });

  it('dashboard stats count paid orders and low stock', async () => {
    type Stats = { today: { n: number }; awaitingShipment: number; last30: { n: number }; last14: { orders: number }[] };
    const before = (await (await admin('/stats')).json()) as Stats;
    await paidOrder(2);
    const res = await admin('/stats');
    expect(res.status).toBe(200);
    const s = (await res.json()) as {
      today: { n: number; kurus: number };
      awaitingShipment: number;
      last30: { n: number };
      lowStock: { sku: string }[];
      last14: { date: string; orders: number }[];
      openMessages: number;
      failedEmails: number;
    };
    expect(s.today.n).toBe(before.today.n + 1);
    expect(s.today.kurus).toBeGreaterThan(0);
    expect(s.awaitingShipment).toBe(before.awaitingShipment + 1);
    expect(s.last30.n).toBe(before.last30.n + 1);
    expect(s.lowStock.map((v) => v.sku)).toContain('BDX-BRD-BLK');
    expect(s.last14).toHaveLength(14);
    expect(s.last14.at(-1)?.orders).toBe((before.last14.at(-1)?.orders ?? 0) + 1);
  });

  it('exports orders as CSV without the TCKN and defuses formulas', async () => {
    const order = await createOrderOk(checkoutBody({ lastName: '=HYPERLINK' } as never));
    const res = await admin('/orders.csv');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/csv');
    expect(res.headers.get('Content-Disposition')).toContain('attachment');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM so Excel reads Turkish letters
    const csv = new TextDecoder().decode(bytes);
    expect(csv).toContain(order.publicNo);
    expect(csv).not.toMatch(/;=HYPERLINK/);
    expect(csv.split('\r\n')[0]).not.toContain('TCKN');
  });

  it('marks contact messages as handled', async () => {
    await env.DB.prepare(`INSERT INTO contact_messages (name, email, subject, message, created_at) VALUES ('A', 'a@b.test', 'Konu', 'Mesaj', ?)`).bind(Date.now()).run();
    const list = (await (await admin('/messages?open=1')).json()) as { items: { id: number; handledAt: number | null }[]; total: number };
    expect(list.total).toBeGreaterThan(0);
    const id = list.items[0]!.id;
    expect((await post(`/messages/${id}/handled`, { handled: true })).status).toBe(200);
    const after = (await (await admin('/messages?open=0')).json()) as { items: { id: number; handledBy: string }[] };
    expect(after.items.find((m) => m.id === id)?.handledBy).toBe('yonetici@bindex.test');
    expect((await post('/messages/999999/handled', { handled: true })).status).toBe(404);
  });
});

describe('site content API', () => {
  beforeEach(async () => {
    await env.DB.prepare('DELETE FROM site_content').run();
  });
  const put = (body: unknown) => admin('/content', { method: 'PUT', body: JSON.stringify(body) });
  type Item = { key: string; value: string; default: string; updatedBy: string | null };

  it('lists every field with its default', async () => {
    const { items } = (await (await admin('/content')).json()) as { items: Item[] };
    const hero = items.find((i) => i.key === 'hero.eyebrow')!;
    expect(hero.value).toBe(hero.default);
    expect(hero.updatedBy).toBeNull();
  });

  it('saves a value and resets it when set back to the default', async () => {
    const res = await put({ 'hero.eyebrow': 'Yeni başlık' });
    expect(res.status).toBe(200);
    const saved = ((await res.json()) as { items: Item[] }).items.find((i) => i.key === 'hero.eyebrow')!;
    expect(saved).toMatchObject({ value: 'Yeni başlık', updatedBy: 'yonetici@bindex.test' });
    await put({ 'hero.eyebrow': saved.default });
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM site_content').first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it('rejects unknown keys and invalid values without saving anything', async () => {
    const res = await put({ 'hero.eyebrow': 'İyi', 'nope.key': 'x', 'contact.email': 'not-an-email', 'faq.items': '[{"q":""}]' });
    expect(res.status).toBe(422);
    const { error } = (await res.json()) as { error: { fields: Record<string, string> } };
    expect(Object.keys(error.fields).sort()).toEqual(['contact.email', 'faq.items', 'nope.key']);
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM site_content').first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it('requires Access like every admin route', async () => {
    expect((await admin('/content', { jwt: null })).status).toBe(401);
  });
});

describe('admin API host lock', () => {
  const prod = { ENVIRONMENT: 'production', ADMIN_ORIGINS: 'https://admin.bindextr.com' } as Env;

  it('in production answers only on the admin panel host', () => {
    expect(adminHostAllowed(prod, 'https://admin.bindextr.com/api/admin/me')).toBe(true);
    expect(adminHostAllowed(prod, 'https://bindextr.com/api/admin/me')).toBe(false);
    expect(adminHostAllowed(prod, 'https://bindex.example.workers.dev/api/admin/me')).toBe(false);
    expect(adminHostAllowed({ ...prod, ADMIN_ORIGINS: '' }, 'https://admin.bindextr.com/api/admin/me')).toBe(false);
  });

  it('accepts any host outside production', () => {
    expect(adminHostAllowed({ ...prod, ENVIRONMENT: 'development' }, 'http://localhost:8787/api/admin/me')).toBe(true);
  });
});
