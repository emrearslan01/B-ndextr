import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '@bindex/shared';
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { settings as settingsTable } from '../db/schema';
import { log } from '../lib/log';

const KEYS = Object.keys(DEFAULT_SETTINGS) as Array<keyof Settings>;

/**
 * Reads all settings. Unknown or corrupt values fall back to the defaults so a bad
 * row never takes the shop down (and is logged).
 */
export async function getSettings(db: Db): Promise<Settings> {
  const rows = await db.select().from(settingsTable);
  const raw: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (!KEYS.includes(row.key as keyof Settings)) continue;
    try {
      raw[row.key] = JSON.parse(row.value);
    } catch {
      log.warn('settings.invalid_json', { key: row.key });
    }
  }
  const parsed = settingsSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  log.error('settings.invalid', { issues: parsed.error.issues.map((i) => i.path.join('.')) });
  return DEFAULT_SETTINGS;
}

export async function saveSettings(db: Db, value: Settings, updatedBy: string): Promise<void> {
  const upsert = (key: keyof Settings) =>
    db
      .insert(settingsTable)
      .values({ key, value: JSON.stringify(value[key]), updatedBy })
      .onConflictDoUpdate({
        target: settingsTable.key,
        set: { value: JSON.stringify(value[key]), updatedBy, updatedAt: sql`(unixepoch('subsec') * 1000)` },
      });
  const [first, ...rest] = KEYS;
  if (!first) return;
  // One atomic batch: settings never end up half-saved.
  await db.batch([upsert(first), ...rest.map(upsert)]);
}
