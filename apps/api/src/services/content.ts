import { CONTENT_DEFAULTS, CONTENT_FIELDS, contentField, type AdminContentField } from '@bindex/shared';

/**
 * Site texts. Values are cached per isolate for a few seconds so serving a page
 * costs at most one small D1 read every CACHE_MS; a save in this isolate clears
 * the cache at once, other isolates pick it up within CACHE_MS.
 */
const CACHE_MS = 15_000;
let cache: { at: number; values: Record<string, string> } | null = null;

export function clearContentCache(): void {
  cache = null;
}

/** Saved overrides only (keys still in the registry). */
async function overrides(db: D1Database): Promise<Map<string, { value: string; updatedAt: number; updatedBy: string | null }>> {
  const { results } = await db.prepare('SELECT key, value, updated_at, updated_by FROM site_content').all<{ key: string; value: string; updated_at: number; updated_by: string | null }>();
  return new Map(results.filter((r) => contentField(r.key)).map((r) => [r.key, { value: r.value, updatedAt: r.updated_at, updatedBy: r.updated_by }]));
}

/** Current value of every field (default when never edited). Never throws: the site must render. */
export async function contentValues(db: D1Database, now = Date.now()): Promise<Record<string, string>> {
  if (cache && now - cache.at < CACHE_MS) return cache.values;
  try {
    const values: Record<string, string> = { ...CONTENT_DEFAULTS };
    for (const [key, row] of await overrides(db)) values[key] = row.value;
    cache = { at: now, values };
    return values;
  } catch {
    return { ...CONTENT_DEFAULTS };
  }
}

export async function adminContent(db: D1Database): Promise<AdminContentField[]> {
  const saved = await overrides(db);
  return CONTENT_FIELDS.map((field) => {
    const row = saved.get(field.key);
    return { ...field, value: row?.value ?? field.default, updatedAt: row?.updatedAt ?? null, updatedBy: row?.updatedBy ?? null };
  });
}

/** Saves changed fields in one batch. A value equal to the default removes the override. */
export async function saveContent(db: D1Database, values: Record<string, string>, email: string): Promise<void> {
  const statements = Object.entries(values).map(([key, value]) =>
    value === CONTENT_DEFAULTS[key]
      ? db.prepare('DELETE FROM site_content WHERE key = ?').bind(key)
      : db
          .prepare(
            `INSERT INTO site_content (key, value, updated_by) VALUES (?, ?, ?)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = (unixepoch('subsec') * 1000)`,
          )
          .bind(key, value, email),
  );
  if (statements.length) await db.batch(statements);
  clearContentCache();
}
