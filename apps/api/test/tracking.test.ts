import { SELF } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE, createOrderOk, mockTurnstile, nextIp, resetCatalog } from './helpers';

beforeEach(async () => {
  await resetCatalog();
  mockTurnstile();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const post = (path: string, body: unknown, ip = nextIp()) =>
  SELF.fetch(`${BASE}/api/orders/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) });

describe('order tracking', () => {
  it('needs both the order number and the e-mail, and reveals no personal data', async () => {
    const order = await createOrderOk();
    const ok = await post('track', { publicNo: order.publicNo.toLowerCase(), email: ' AYSE@example.com ' });
    expect(ok.status).toBe(200);
    const body = await ok.json<Record<string, unknown>>();
    expect(body).toMatchObject({ publicNo: order.publicNo, status: 'pending_payment', delivery: { city: 'İstanbul', district: 'Kadıköy' } });
    const raw = JSON.stringify(body);
    for (const secret of ['ayse@example.com', 'Moda Cad', '5321234567', 'Yılmaz']) expect(raw).not.toContain(secret);
  });

  it('answers a wrong e-mail and an unknown number identically', async () => {
    const order = await createOrderOk();
    const wrongEmail = await post('track', { publicNo: order.publicNo, email: 'someone@example.com' });
    const unknown = await post('track', { publicNo: 'BDX-2026-999999', email: 'ayse@example.com' });
    expect(wrongEmail.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(await wrongEmail.json()).toEqual(await unknown.json());
  });

  it('validates the order number format in Turkish', async () => {
    const res = await post('track', { publicNo: '123', email: 'x@example.com' });
    expect(res.status).toBe(422);
    const body = await res.json<{ error: { fields: Record<string, string> } }>();
    expect(body.error.fields['publicNo']).toMatch(/BDX-2026-000123/);
  });

  it('rate limits tracking per IP', async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await post('track', { publicNo: 'BDX-2026-999999', email: 'a@example.com' }, ip)).status);
    expect(statuses).toContain(429);
  });
});

describe('order result', () => {
  it('requires the access token returned at creation', async () => {
    const order = await createOrderOk();
    expect((await post('result', { publicNo: order.publicNo, token: order.accessToken })).status).toBe(200);
    const wrong = await post('result', { publicNo: order.publicNo, token: 'A'.repeat(43) });
    expect(wrong.status).toBe(404);
  });
});
