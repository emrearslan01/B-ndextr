import { HttpError } from '../lib/errors';

/**
 * Idempotency-Key handling for POST endpoints that create things.
 *
 *  - first request with a key claims it (INSERT … ON CONFLICT DO NOTHING)
 *  - a retry with the same key and body gets the stored response
 *  - the same key with a different body is rejected (422)
 *  - a retry while the first request is still running gets 409
 */

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,128}$/;

export type Claim = { kind: 'claimed' } | { kind: 'replay'; status: number; body: string };

export async function claimKey(db: D1Database, scope: string, key: string, requestHash: string): Promise<Claim> {
  if (!IDEMPOTENCY_KEY.test(key)) {
    throw new HttpError(400, 'idempotency_key_invalid', 'Geçersiz istek anahtarı. Sayfayı yenileyip tekrar dene.');
  }
  const inserted = await db
    .prepare(`INSERT INTO idempotency_keys (scope, key, request_hash) VALUES (?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(scope, key, requestHash)
    .run();
  if (inserted.meta.changes === 1) return { kind: 'claimed' };

  const row = await db
    .prepare(`SELECT request_hash, response_status, response_body FROM idempotency_keys WHERE scope = ? AND key = ?`)
    .bind(scope, key)
    .first<{ request_hash: string; response_status: number | null; response_body: string | null }>();
  if (!row) return claimKey(db, scope, key, requestHash); // expired between the two statements
  if (row.request_hash !== requestHash) {
    throw new HttpError(422, 'idempotency_key_reused', 'Bu istek anahtarı farklı bir sipariş için kullanılmış. Sayfayı yenileyip tekrar dene.');
  }
  if (row.response_status === null || row.response_body === null) {
    throw new HttpError(409, 'request_in_progress', 'Siparişin işleniyor, lütfen birkaç saniye bekle.');
  }
  return { kind: 'replay', status: row.response_status, body: row.response_body };
}

export async function storeResponse(db: D1Database, scope: string, key: string, status: number, body: unknown): Promise<void> {
  await db
    .prepare(`UPDATE idempotency_keys SET response_status = ?, response_body = ? WHERE scope = ? AND key = ?`)
    .bind(status, JSON.stringify(body), scope, key)
    .run();
}

/** Releases a claim after a failure that the client may retry (e.g. out of stock, validation). */
export async function releaseKey(db: D1Database, scope: string, key: string): Promise<void> {
  await db.prepare(`DELETE FROM idempotency_keys WHERE scope = ? AND key = ? AND response_status IS NULL`).bind(scope, key).run();
}
