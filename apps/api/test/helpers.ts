import { env, SELF } from 'cloudflare:test';
import { vi } from 'vitest';
import type { CheckoutInput } from '@bindex/shared';

export const BASE = 'https://bindex.test';

/** Makes Turnstile's siteverify answer `success` without touching the network. */
export function mockTurnstile(success = true, action = 'checkout') {
  const realFetch = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith('https://challenges.cloudflare.com/turnstile/')) {
      return Response.json(success ? { success: true, action } : { success: false, 'error-codes': ['invalid-input-response'] });
    }
    return realFetch(input, init);
  });
}

export function checkoutBody(overrides: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    items: [{ sku: 'BDX-BLK-GLD', qty: 1 }],
    contact: { firstName: 'Ayşe', lastName: 'Yılmaz', email: 'ayse@example.com', phone: '0532 123 45 67' },
    shippingAddress: { city: 'İstanbul', district: 'Kadıköy', addressLine: 'Moda Cad. No: 1 Daire: 2' },
    billing: { type: 'individual', fullName: 'Ayşe Yılmaz' },
    billingSameAsShipping: true,
    consents: { distanceSales: true, kvkk: true, marketing: false },
    turnstileToken: 'XXXX.DUMMY.TOKEN',
    ...overrides,
  };
}

let keyCounter = 0;
export const newKey = () => `test-key-${Date.now()}-${++keyCounter}-abcdef`;

export interface CreatedOrderResponse {
  publicNo: string;
  accessToken: string;
  payment: { redirectUrl?: string };
}

let ipCounter = 0;
export const nextIp = () => `10.${Math.floor(++ipCounter / 250) % 250}.${ipCounter % 250}.${Math.floor(Math.random() * 250)}`;

export function postOrder(body: unknown, key = newKey(), ip = nextIp()) {
  return SELF.fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, 'CF-Connecting-IP': ip },
    body: JSON.stringify(body),
  });
}

export async function createOrderOk(body: unknown = checkoutBody()): Promise<CreatedOrderResponse & { orderId: string }> {
  const res = await postOrder(body);
  if (res.status !== 201) throw new Error(`order failed ${res.status}: ${await res.text()}`);
  const data = await res.json<CreatedOrderResponse>();
  const row = await env.DB.prepare('SELECT id FROM orders WHERE public_no = ?').bind(data.publicNo).first<{ id: string }>();
  return { ...data, orderId: row!.id };
}

export async function setVariant(sku: string, fields: { stock_mode?: string; stock_qty?: number; reserved_qty?: number; price_kurus?: number; active?: number }) {
  const cols = Object.keys(fields);
  await env.DB.prepare(`UPDATE variants SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE sku = ?`)
    .bind(...Object.values(fields), sku)
    .run();
}

export const variantRow = (sku: string) =>
  env.DB.prepare('SELECT stock_qty, reserved_qty, stock_mode FROM variants WHERE sku = ?').bind(sku).first<{ stock_qty: number; reserved_qty: number; stock_mode: string }>();

export const orderRow = (id: string) => env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();

/** Walks the mock payment page like a browser: page → button → auto-submitted signed callback. */
export async function payWithMock(redirectUrl: string, outcome: 'paid' | 'failed') {
  const page = await SELF.fetch(`${BASE}${redirectUrl}`);
  if (page.status !== 200) throw new Error(`mock page ${page.status}`);
  const complete = await SELF.fetch(`${BASE}${redirectUrl}/complete`, {
    method: 'POST',
    body: new URLSearchParams({ outcome }),
  });
  const html = await complete.text();
  const payload = /name="payload" value="([^"]+)"/.exec(html)?.[1];
  const signature = /name="signature" value="([^"]+)"/.exec(html)?.[1];
  if (!payload || !signature) throw new Error('no signed form in mock completion page');
  return { payload, signature, callback: () => postCallback(payload, signature) };
}

export function postCallback(payload: string, signature: string) {
  return SELF.fetch(`${BASE}/api/payments/callback/mock`, {
    method: 'POST',
    body: new URLSearchParams({ payload, signature }),
    redirect: 'manual',
  });
}

/** Puts the catalogue back to the seeded state (D1 storage is shared by the tests of a file). */
export async function resetCatalog() {
  await env.DB.batch([
    env.DB.prepare(`UPDATE variants SET stock_mode = 'preorder', stock_qty = 0, reserved_qty = 0, price_kurus = 349900, active = 1`),
    env.DB.prepare(`UPDATE settings SET value = '0' WHERE key = 'shippingFeeKurus'`),
    env.DB.prepare(`UPDATE settings SET value = 'null' WHERE key = 'freeShippingThresholdKurus'`),
  ]);
}
