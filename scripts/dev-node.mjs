// The built site and the real API on plain Node, for PCs where wrangler's
// workerd.exe is blocked (Windows Smart App Control):  pnpm dev:node
//
// Local development only. The database is a SQLite file in .wrangler/, the
// settings come from .dev.vars. Differences from `wrangler dev`: site texts
// saved in the admin panel are not written into the pages, rate limits always
// pass and there is no cron.
import { createServer } from 'node:http';
import { mkdirSync, readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { parseEnv } from 'node:util';
import { build } from './esbuild.mjs';

const PORT = Number(process.env.PORT ?? 4321);
const DIST = resolve('apps/web/dist');
const DB_FILE = process.env.DB_FILE ?? '.wrangler/dev-node.sqlite';
mkdirSync('.wrangler', { recursive: true });

// ---- database: migrations and seed data
const sqlite = new DatabaseSync(DB_FILE);
sqlite.exec('PRAGMA foreign_keys = ON; CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)');
for (const name of readdirSync('apps/api/migrations').filter((f) => f.endsWith('.sql')).sort()) {
  if (sqlite.prepare('SELECT 1 FROM _migrations WHERE name = ?').get(name)) continue;
  sqlite.exec(readFileSync(join('apps/api/migrations', name), 'utf8'));
  sqlite.prepare('INSERT INTO _migrations VALUES (?)').run(name);
}
sqlite.exec(readFileSync('apps/api/seed/seed.sql', 'utf8'));

// ---- the part of the D1 interface the API uses, on top of node:sqlite
class Statement {
  constructor(sql, params = []) { this.sql = sql; this.params = params; }
  bind(...params) { return new Statement(this.sql, params.map((p) => (typeof p === 'boolean' ? Number(p) : p))); }
  exec() {
    const st = sqlite.prepare(this.sql);
    if (st.columns().length) {
      const results = st.all(...this.params);
      return { success: true, results, meta: { changes: Number(sqlite.prepare('SELECT changes() AS n').get().n) } };
    }
    const { changes, lastInsertRowid } = st.run(...this.params);
    return { success: true, results: [], meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) } };
  }
  async all() { return this.exec(); }
  async run() { return this.exec(); }
  async raw() {
    const st = sqlite.prepare(this.sql);
    st.setReturnArrays(true);
    return st.all(...this.params);
  }
  async first(column) {
    const row = sqlite.prepare(this.sql).get(...this.params) ?? null;
    return row && column ? row[column] : row;
  }
}
const DB = {
  prepare: (sql) => new Statement(sql),
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const out = statements.map((s) => s.exec());
      sqlite.exec('COMMIT');
      return out;
    } catch (e) {
      sqlite.exec('ROLLBACK');
      throw e;
    }
  },
};

// ---- the API itself
crypto.subtle.timingSafeEqual ??= (a, b) => timingSafeEqual(new Uint8Array(a.buffer ?? a), new Uint8Array(b.buffer ?? b)); // Workers have it, Node does not
const outfile = '.wrangler/dev-node.mjs';
await build({ entryPoints: ['apps/api/src/app.ts'], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile, logLevel: 'warning' });
const app = (await import(pathToFileURL(resolve(outfile)).href)).createApp();
const pass = { limit: async () => ({ success: true }) };
const env = {
  ...parseEnv(readFileSync(existsSync('.dev.vars') ? '.dev.vars' : '.dev.vars.example', 'utf8')),
  SITE_URL: `http://localhost:${PORT}`,
  DB, ORDER_RATE_LIMITER: pass, TRACK_RATE_LIMITER: pass, CONTACT_RATE_LIMITER: pass, VOTE_RATE_LIMITER: pass,
};
if (env.ENVIRONMENT !== 'development') throw new Error('dev-node only runs with ENVIRONMENT=development');

// ---- static files
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
const isFile = (p) => p.startsWith(DIST + sep) && existsSync(p) && statSync(p).isFile();
function serveFile(pathname, res) {
  const base = resolve(join(DIST, pathname));
  const file = [base, `${base}.html`, join(base, 'index.html'), join(DIST, 'index.html')].slice(0, pathname === '/' ? 4 : 3).find(isFile);
  const found = file ?? join(DIST, '404.html');
  res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(found)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(readFileSync(found));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, env.SITE_URL);
    if (!url.pathname.startsWith('/api/')) return serveFile(decodeURIComponent(url.pathname), res);
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)]));
    headers.set('CF-Connecting-IP', '127.0.0.1');
    const later = [];
    const out = await app.fetch(
      new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }),
      env,
      { waitUntil: (p) => later.push(p), passThroughOnException() {} },
    );
    res.writeHead(out.status, [...out.headers].flat());
    res.end(Buffer.from(await out.arrayBuffer()));
    await Promise.allSettled(later);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(PORT, 'localhost', () => console.log(`Site and API: http://localhost:${PORT}`));
