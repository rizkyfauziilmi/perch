import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from './database.js';
import { checks, monitors } from './schema.js';

describe('database migrations', () => {
  let dataDir: string;
  let db: Database;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), 'perch-db-'));
    db = openDatabase(dataDir);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('creates the schema and index', () => {
    const tables = db.$client
      .prepare("select name from sqlite_master where type = 'table'")
      .all() as { name: string }[];
    expect(tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['monitors', 'checks', '__drizzle_migrations']),
    );

    const monitorColumns = db.$client
      .prepare("pragma table_info('monitors')")
      .all() as { name: string }[];
    expect(monitorColumns.map((column) => column.name)).toEqual([
      'id',
      'name',
      'url',
      'enabled',
      'status',
      'consecutive_failures',
      'last_checked_at',
      'down_since',
      'created_at',
      'updated_at',
    ]);

    const checkColumns = db.$client
      .prepare("pragma table_info('checks')")
      .all() as { name: string }[];
    expect(checkColumns.map((column) => column.name)).toEqual([
      'id',
      'monitor_id',
      'ok',
      'status_code',
      'latency_ms',
      'error',
      'checked_at',
    ]);

    const indexes = db.$client
      .prepare("pragma index_list('checks')")
      .all() as { name: string }[];
    expect(indexes.map((index) => index.name)).toContain(
      'checks_monitor_id_checked_at_idx',
    );
  });

  it('sets the SQLite pragmas', () => {
    expect(db.$client.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.$client.pragma('busy_timeout', { simple: true })).toBe(5000);
  });

  it('is idempotent', () => {
    const countMigrations = () =>
      (
        db.$client
          .prepare('select count(*) as count from __drizzle_migrations')
          .get() as { count: number }
      ).count;

    const before = countMigrations();
    migrate(db, {
      migrationsFolder: join(import.meta.dirname, '..', '..', 'drizzle'),
    });
    expect(countMigrations()).toBe(before);
  });

  it('applies defaults and cascades monitor deletion to checks', () => {
    const monitor = db
      .insert(monitors)
      .values({ name: 'Example', url: 'https://example.com' })
      .returning()
      .get();
    expect(monitor.status).toBe('pending');
    expect(monitor.enabled).toBe(true);
    expect(monitor.createdAt).toBeInstanceOf(Date);

    db.insert(checks)
      .values({ monitorId: monitor.id, ok: true })
      .run();
    expect(db.select().from(checks).all()).toHaveLength(1);

    db.delete(monitors).where(eq(monitors.id, monitor.id)).run();
    expect(db.select().from(checks).all()).toHaveLength(0);
  });

  it('rejects invalid monitor status', () => {
    expect(() =>
      db
        .insert(monitors)
        .values({ name: 'Bad', url: 'https://example.com', status: 'broken' as never })
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });
});
