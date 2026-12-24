import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE, mockTurnstile, nextIp } from './helpers';

beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => undefined));
afterEach(() => vi.restoreAllMocks());

const send = (data: object) =>
  SELF.fetch(`${BASE}/api/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': nextIp() },
    body: JSON.stringify({ turnstileToken: 'XXXX.DUMMY', ...data }),
  });

describe('POST /api/notify', () => {
  it('stores an address once and answers the same the second time', async () => {
    mockTurnstile(true, 'notify');
    expect((await send({ email: 'Ayse@Example.com', lang: 'en' })).status).toBe(201);
    expect((await send({ email: 'ayse@example.com' })).status).toBe(201);
    const { results } = await env.DB.prepare('SELECT email, lang FROM subscribers').all();
    expect(results).toEqual([{ email: 'ayse@example.com', lang: 'en' }]);
  });

  it('refuses a wrong address and a failed Turnstile check', async () => {
    mockTurnstile(true, 'notify');
    expect((await send({ email: 'ayse' })).status).toBe(422);
    vi.restoreAllMocks();
    mockTurnstile(false);
    expect((await send({ email: 'b@example.com' })).status).toBe(400);
  });

  it('keeps the list behind the admin login', async () => {
    expect((await SELF.fetch(`${BASE}/api/admin/subscribers.csv`)).status).toBeGreaterThanOrEqual(401);
  });
});
