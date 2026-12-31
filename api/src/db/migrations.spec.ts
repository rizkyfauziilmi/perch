import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Sqlite from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from './database.js';
import {
  checks,
  monitors,
  webhookDeliveries,
  webhooks,
} from './schema.js';

const migrationsDir = join(import.meta.dirname, '..', '..', 'drizzle');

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
      expect.arrayContaining([
        'monitors',
        'checks',
        'webhooks',
        'webhook_deliveries',
        '__drizzle_migrations',
      ]),
    );
    expect(tables.map((table) => table.name)).not.toContain('settings');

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

    const webhookColumns = db.$client
      .prepare("pragma table_info('webhooks')")
      .all() as { name: string }[];
    expect(webhookColumns.map((column) => column.name)).toEqual([
      'id',
      'url',
      'created_at',
      'updated_at',
      'enabled',
    ]);

    const deliveryColumns = db.$client
      .prepare("pragma table_info('webhook_deliveries')")
      .all() as { name: string }[];
    expect(deliveryColumns.map((column) => column.name)).toEqual([
      'id',
      'webhook_id',
      'monitor_id',
      'monitor_name',
      'monitor_url',
      'event',
      'outcome',
      'http_status',
      'duration_ms',
      'error',
      'attempted_at',
      'payload',
    ]);

    const deliveryIndexes = db.$client
      .prepare("pragma index_list('webhook_deliveries')")
      .all() as { name: string }[];
    expect(deliveryIndexes.map((index) => index.name)).toContain(
      'webhook_deliveries_webhook_id_attempted_at_idx',
    );
  });

  it('creates the singleton webhook row with webhooks disabled', () => {
    const rows = db.select().from(webhooks).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 1, url: null, enabled: false });
    expect(rows[0]?.createdAt).toBeInstanceOf(Date);
    expect(rows[0]?.updatedAt).toBeInstanceOf(Date);
  });

  it('rejects a second webhook row', () => {
    expect(() =>
      db.insert(webhooks).values({ id: 2, url: null }).run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it('moves an existing settings webhook URL into webhooks and drops settings', () => {
    const sqlite = new Sqlite(':memory:');
    try {
      sqlite.exec(
        readFileSync(join(migrationsDir, '0000_eager_mantis.sql'), 'utf8'),
      );
      sqlite.exec(
        readFileSync(join(migrationsDir, '0001_sloppy_kulan_gath.sql'), 'utf8'),
      );
      sqlite
        .prepare(
          'update settings set alert_webhook_url = ? where id = 1',
        )
        .run('https://hooks.example.com/old?token=secret');
      sqlite.exec(
        readFileSync(join(migrationsDir, '0002_same_jean_grey.sql'), 'utf8'),
      );
      sqlite.exec(
        readFileSync(join(migrationsDir, '0003_wise_stranger.sql'), 'utf8'),
      );
      sqlite.exec(
        readFileSync(join(migrationsDir, '0004_large_chat.sql'), 'utf8'),
      );

      const row = sqlite
        .prepare('select id, url, enabled from webhooks where id = 1')
        .get() as { id: number; url: string | null; enabled: number };
      expect(row).toEqual({
        id: 1,
        url: 'https://hooks.example.com/old?token=secret',
        enabled: 1,
      });

      const tables = sqlite
        .prepare("select name from sqlite_master where type = 'table'")
        .all() as { name: string }[];
      expect(tables.map((table) => table.name)).not.toContain('settings');
    } finally {
      sqlite.close();
    }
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
    migrate(db, { migrationsFolder: migrationsDir });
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

    db.insert(checks).values({ monitorId: monitor.id, ok: true }).run();
    expect(db.select().from(checks).all()).toHaveLength(1);

    db.delete(monitors).where(eq(monitors.id, monitor.id)).run();
    expect(db.select().from(checks).all()).toHaveLength(0);
  });

  it('cascades webhook deletion to deliveries', () => {
    db.insert(webhookDeliveries)
      .values({
        webhookId: 1,
        monitorId: 1,
        monitorName: 'Example',
        monitorUrl: 'https://example.com',
        event: 'down',
        outcome: 'failed',
        httpStatus: null,
        durationMs: 5000,
        error: 'timed out',
        attemptedAt: new Date(),
        payload: '{}',
      })
      .run();
    expect(db.select().from(webhookDeliveries).all()).toHaveLength(1);

    db.delete(webhooks).where(eq(webhooks.id, 1)).run();
    expect(db.select().from(webhookDeliveries).all()).toHaveLength(0);
  });

  it('rejects invalid monitor status and delivery values', () => {
    expect(() =>
      db
        .insert(monitors)
        .values({ name: 'Bad', url: 'https://example.com', status: 'broken' as never })
        .run(),
    ).toThrow(/CHECK constraint failed/);

    expect(() =>
      db
        .insert(webhookDeliveries)
        .values({
          webhookId: 1,
          monitorId: 1,
          monitorName: 'Example',
          monitorUrl: 'https://example.com',
          event: 'down',
          outcome: 'unknown' as never,
          httpStatus: null,
          durationMs: 1,
          error: null,
          attemptedAt: new Date(),
          payload: '{}',
        })
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });
});
