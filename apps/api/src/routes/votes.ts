import { Hono } from 'hono';
import { VOTE_QUESTIONS, voteSchema, type VotesResponse } from '@bindex/shared';
import type { AppEnv } from '../env';
import { sha256Hex } from '../lib/crypto';
import { parseOrThrow, readJson } from '../lib/errors';
import { rateLimit } from '../middleware/rate-limit';
import { contentValues } from '../services/content';

/** Ids of the current questions: a changed question gets a new id and starts at zero. */
async function questionIds(db: D1Database): Promise<string[]> {
  const texts = await contentValues(db);
  return Promise.all(VOTE_QUESTIONS.map(async (key) => (await sha256Hex(texts[key] ?? key)).slice(0, 16)));
}

async function totals(db: D1Database, ids: string[]): Promise<VotesResponse> {
  const { results } = await db
    .prepare(`SELECT question, yes, no FROM vote_totals WHERE question IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ question: string; yes: number; no: number }>();
  const rows = new Map(results.map((r) => [r.question, r]));
  return { questions: ids.map((id) => ({ id, yes: rows.get(id)?.yes ?? 0, no: rows.get(id)?.no ?? 0 })) };
}

/** Votes on the home page: one per browser and question, and it can be changed. */
export const voteRoutes = new Hono<AppEnv>()
  .get('/', async (c) => c.json(await totals(c.env.DB, await questionIds(c.env.DB))))
  .post('/', rateLimit('VOTE_RATE_LIMITER'), async (c) => {
    const { question, voter, yes } = parseOrThrow(voteSchema, await readJson(c.req.raw));
    const ids = await questionIds(c.env.DB);
    await c.env.DB.prepare(`INSERT INTO votes (question, voter, yes) VALUES (?, ?, ?) ON CONFLICT (question, voter) DO UPDATE SET yes = excluded.yes`)
      .bind(ids[question - 1], voter, yes ? 1 : 0)
      .run();
    return c.json(await totals(c.env.DB, ids));
  });
