import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE, mockTurnstile, nextIp } from './helpers';

beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => undefined));
afterEach(() => vi.restoreAllMocks());

const body = { name: 'Ayşe Yılmaz', email: 'ayse@example.com', subject: 'Kurumsal alım', message: 'Merhaba, 50 adet için fiyat alabilir miyim?', turnstileToken: 'XXXX.DUMMY' };
const send = (data: unknown, ip = nextIp()) =>
  SELF.fetch(`${BASE}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(data) });

describe('POST /api/contact', () => {
  it('stores a valid message', async () => {
    mockTurnstile(true, 'contact');
    expect((await send(body)).status).toBe(201);
    const row = await env.DB.prepare(`SELECT subject FROM contact_messages ORDER BY id DESC LIMIT 1`).first<{ subject: string }>();
    expect(row?.subject).toBe('Kurumsal alım');
  });

  it('returns Turkish field errors', async () => {
    mockTurnstile(true, 'contact');
    const res = await send({ ...body, message: 'kısa', email: 'x' });
    expect(res.status).toBe(422);
    const { error } = await res.json<{ error: { fields: Record<string, string> } }>();
    expect(error.fields['message']).toMatch(/en az 10/);
    expect(error.fields['email']).toBeTruthy();
  });

  it('refuses a failed Turnstile check', async () => {
    mockTurnstile(false);
    expect((await send(body)).status).toBe(400);
  });

  it('is rate limited per IP', async () => {
    mockTurnstile(true, 'contact');
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await send(body, ip)).status);
    expect(statuses).toContain(429);
  });
});

describe('security headers', () => {
  it('are set on API responses', async () => {
    const res = await SELF.fetch(`${BASE}/api/health`);
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
