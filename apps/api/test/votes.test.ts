import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { VotesResponse } from '@bindex/shared';
import { clearContentCache } from '../src/services/content';
import votesOnly, { memoryLimiter } from '../src/votes-only';
import { BASE, nextIp } from './helpers';

const read = async () => (await SELF.fetch(`${BASE}/api/votes`)).json<VotesResponse>();
const vote = (data: unknown, ip = nextIp()) =>
  SELF.fetch(`${BASE}/api/votes`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(data) });
const counts = (r: VotesResponse, n: number) => [r.questions[n - 1]!.yes, r.questions[n - 1]!.no];

describe('/api/votes', () => {
  it('counts one vote per browser, which can be changed', async () => {
    const [yes, no] = counts(await read(), 1) as [number, number];
    const voter = crypto.randomUUID();
    for (const answer of [true, true]) expect((await vote({ question: 1, voter, yes: answer })).status).toBe(200);
    expect(counts(await read(), 1)).toEqual([yes + 1, no]);
    const changed = await (await vote({ question: 1, voter, yes: false })).json<VotesResponse>();
    expect(counts(changed, 1)).toEqual([yes, no + 1]);
    await vote({ question: 1, voter: crypto.randomUUID(), yes: true });
    expect(counts(await read(), 1)).toEqual([yes + 1, no + 1]);
  });

  it('starts at zero when the question changes', async () => {
    await vote({ question: 2, voter: crypto.randomUUID(), yes: true });
    expect(counts(await read(), 2)[0]).toBeGreaterThan(0);
    await env.DB.prepare(`INSERT INTO site_content (key, value) VALUES ('vote.q2', 'Yeni soru?')`).run();
    clearContentCache();
    expect(counts(await read(), 2)).toEqual([0, 0]);
    await env.DB.prepare(`DELETE FROM site_content WHERE key = 'vote.q2'`).run();
    clearContentCache();
  });

  it('refuses invalid votes', async () => {
    const voter = crypto.randomUUID();
    for (const bad of [{ question: 4, voter, yes: true }, { question: 1, voter: 'me', yes: true }, { question: 1, voter, yes: 'yes' }]) {
      expect((await vote(bad)).status).toBe(422);
    }
  });

  it('is rate limited per IP', async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 16; i++) statuses.push((await vote({ question: 3, voter: crypto.randomUUID(), yes: true }, ip)).status);
    expect(statuses).toContain(429);
  });
});

describe('votes behind the showcase site', () => {
  const ask = (path: string, init?: RequestInit) => votesOnly.fetch!(new Request(BASE + path, init) as never, env as never, {} as never);

  it('answers votes and nothing else', async () => {
    const before = await (await ask('/api/votes')).json<VotesResponse>();
    const res = await ask('/api/votes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 1, voter: crypto.randomUUID(), yes: true }) });
    expect(counts(await res.json<VotesResponse>(), 1)[0]).toBe(counts(before, 1)[0]! + 1);
    for (const path of ['/api/orders', '/api/admin/orders', '/api/products']) expect((await ask(path)).status).toBe(404);
  });

  it('limits votes per key and minute', async () => {
    let now = 0;
    const limiter = memoryLimiter(2, 60_000, () => now);
    const go = async (key: string) => (await limiter.limit({ key })).success;
    expect([await go('a'), await go('a'), await go('a'), await go('b')]).toEqual([true, true, false, true]);
    now = 60_000;
    expect(await go('a')).toBe(true);
  });
});
