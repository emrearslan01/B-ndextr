import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from './schema';

export type Db = DrizzleD1Database<typeof schema>;

export const getDb = (d1: D1Database): Db => drizzle(d1, { schema });

/** True when a D1 error was raised by the named CHECK / UNIQUE constraint. */
export function isConstraintError(err: unknown, constraint?: string): boolean {
  const msg = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? '')}` : String(err);
  if (!/constraint failed/i.test(msg)) return false;
  return constraint === undefined || msg.includes(constraint);
}
