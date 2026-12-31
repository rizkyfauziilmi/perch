import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { checks, monitors } from '../db/schema.js';
import { RETENTION_MS } from './constants.js';
import { pruneChecks } from './retention.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-retention-unit-'));

describe('pruneChecks', () => {
  let db: Database;

  beforeAll(() => {
    db = openDatabase(dataDir);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    db.delete(checks).run();
    db.delete(monitors).run();
  });

  function seedMonitor(): number {
    const [monitor] = db
      .insert(monitors)
      .values({ name: 'Website', url: 'https://example.com' })
      .returning({ id: monitors.id })
      .all();
    return monitor!.id;
  }

  it('deletes checks older than the retention window', () => {
    const monitorId = seedMonitor();
    const now = new Date('2026-12-31T12:00:00.000Z').getTime();
    const seed = (ageMs: number) => {
      db.insert(checks)
        .values({
          monitorId,
          ok: true,
          statusCode: 200,
          latencyMs: 10,
          checkedAt: new Date(now - ageMs),
        })
        .run();
    };
    seed(RETENTION_MS + 1);
    seed(RETENTION_MS);
    seed(1000);

    expect(pruneChecks(db, now)).toBe(1);
    const remaining = db.select().from(checks).all();
    expect(remaining).toHaveLength(2);
    expect(db.select().from(monitors).all()).toHaveLength(1);
  });

  it('does nothing when there are only recent checks', () => {
    const monitorId = seedMonitor();
    const now = Date.now();
    db.insert(checks)
      .values({
        monitorId,
        ok: true,
        statusCode: 200,
        latencyMs: 10,
        checkedAt: new Date(now - 60_000),
      })
      .run();

    expect(pruneChecks(db, now)).toBe(0);
    expect(db.select().from(checks).all()).toHaveLength(1);
  });
});
