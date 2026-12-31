import { lt } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { checks } from '../db/schema.js';
import { RETENTION_MS } from './constants.js';

export function pruneChecks(
  db: Database,
  now: Date | number = Date.now(),
): number {
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const cutoff = new Date(nowMs - RETENTION_MS);
  const result = db.delete(checks).where(lt(checks.checkedAt, cutoff)).run();
  return result.changes;
}
