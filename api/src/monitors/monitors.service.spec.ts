import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { checks, monitors } from '../db/schema.js';
import { MonitorsService } from './monitors.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-monitors-unit-'));

describe('MonitorsService', () => {
  let db: Database;
  let service: MonitorsService;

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
    service = new MonitorsService(db);
  });

  it('creates a monitor with default status and null stats', () => {
    const created = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });

    expect(created).toMatchObject({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
      status: 'pending',
      consecutiveFailures: 0,
      lastCheckedAt: null,
      downSince: null,
      lastLatencyMs: null,
      uptime24h: null,
      uptime7d: null,
    });
  });

  it('lists monitors newest first with stats', () => {
    const first = service.create({
      name: 'First',
      url: 'https://first.example.com',
      enabled: true,
    });
    const second = service.create({
      name: 'Second',
      url: 'https://second.example.com',
      enabled: false,
    });

    const list = service.list();
    expect(list.map((monitor) => monitor.id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  it('computes last latency and uptime over 24h and 7d windows', () => {
    const monitor = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });
    const now = Date.now();
    const seed = (ok: boolean, ageMs: number, latencyMs: number | null) => {
      db.insert(checks)
        .values({
          monitorId: monitor.id,
          ok,
          statusCode: ok ? 200 : 503,
          latencyMs,
          error: ok ? null : 'Request failed',
          checkedAt: new Date(now - ageMs),
        })
        .run();
    };

    seed(true, 8 * 24 * 60 * 60 * 1000, 90);
    seed(false, 2 * 24 * 60 * 60 * 1000, null);
    seed(true, 2 * 60 * 60 * 1000, 80);
    seed(false, 60 * 60 * 1000, null);
    seed(true, 10 * 60 * 1000, 120);

    const detail = service.get(monitor.id);
    expect(detail.lastLatencyMs).toBe(120);
    expect(detail.uptime24h).toBe(66.7);
    expect(detail.uptime7d).toBe(50);
  });

  it('uses the latest check latency even when it is null', () => {
    const monitor = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });
    db.insert(checks)
      .values([
        {
          monitorId: monitor.id,
          ok: true,
          statusCode: 200,
          latencyMs: 50,
          checkedAt: new Date(Date.now() - 120_000),
        },
        {
          monitorId: monitor.id,
          ok: false,
          statusCode: null,
          latencyMs: null,
          error: 'Timeout',
          checkedAt: new Date(Date.now() - 60_000),
        },
      ])
      .run();

    const detail = service.get(monitor.id);
    expect(detail.lastLatencyMs).toBeNull();
    expect(detail.uptime24h).toBe(50);
  });

  it('returns the latest 100 checks newest first', () => {
    const monitor = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });
    const base = Date.now() - 200_000;
    db.insert(checks)
      .values(
        Array.from({ length: 105 }, (_, index) => ({
          monitorId: monitor.id,
          ok: true,
          statusCode: 200,
          latencyMs: index,
          checkedAt: new Date(base + index * 1000),
        })),
      )
      .run();

    const detail = service.get(monitor.id);
    expect(detail.checks).toHaveLength(100);
    expect(detail.checks[0]?.latencyMs).toBe(104);
    expect(detail.checks[99]?.latencyMs).toBe(5);
  });

  it('updates fields and refreshes updatedAt', async () => {
    const created = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const updated = service.update(created.id, { name: 'Renamed' });
    expect(updated).toMatchObject({
      id: created.id,
      name: 'Renamed',
      url: 'https://example.com',
      enabled: true,
    });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.updatedAt).getTime(),
    );
  });

  it('deletes a monitor and its checks', () => {
    const monitor = service.create({
      name: 'Website',
      url: 'https://example.com',
      enabled: true,
    });
    db.insert(checks)
      .values({
        monitorId: monitor.id,
        ok: true,
        statusCode: 200,
        latencyMs: 10,
      })
      .run();

    service.remove(monitor.id);

    expect(service.list()).toEqual([]);
    expect(db.select().from(checks).all()).toEqual([]);
    expect(() => service.get(monitor.id)).toThrow('Monitor not found');
  });

  it('throws not found for unknown monitors', () => {
    expect(() => service.get(999)).toThrow('Monitor not found');
    expect(() => service.update(999, { name: 'Nope' })).toThrow(
      'Monitor not found',
    );
    expect(() => service.remove(999)).toThrow('Monitor not found');
  });
});
