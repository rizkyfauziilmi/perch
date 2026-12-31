import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDrizzleToken } from '@nestjs/drizzle';
import { ScheduleModule } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { checks, monitors } from '../db/schema.js';
import { CheckerService } from './checker.service.js';
import {
  CHECK_INTERVAL_MS,
  PRUNE_INTERVAL_MS,
  RETENTION_MS,
} from './constants.js';
import { SchedulerService } from './scheduler.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-scheduler-unit-'));

describe('SchedulerService', () => {
  let db: Database;
  let apps: INestApplication[];

  beforeAll(() => {
    db = openDatabase(dataDir);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    apps = [];
    db.delete(checks).run();
    db.delete(monitors).run();
  });

  afterEach(async () => {
    for (const app of apps) {
      await app.close();
    }
    vi.useRealTimers();
  });

  async function createApp(runTick: () => Promise<unknown>) {
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        SchedulerService,
        { provide: CheckerService, useValue: { runTick } },
        { provide: getDrizzleToken(), useValue: db },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    apps.push(app);
    return app;
  }

  function seedMonitor(): number {
    const [monitor] = db
      .insert(monitors)
      .values({ name: 'Website', url: 'https://example.com' })
      .returning({ id: monitors.id })
      .all();
    return monitor!.id;
  }

  function seedCheck(monitorId: number, ageMs: number): void {
    db.insert(checks)
      .values({
        monitorId,
        ok: true,
        statusCode: 200,
        latencyMs: 10,
        checkedAt: new Date(Date.now() - ageMs),
      })
      .run();
  }

  it('runs the check on startup and every interval until destroyed', async () => {
    vi.useFakeTimers();
    const runTick = vi.fn(async () => ({
      checked: 0,
      succeeded: 0,
      failed: 0,
    }));
    const app = await createApp(runTick);
    await app.init();
    await vi.advanceTimersByTimeAsync(0);
    expect(runTick).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(runTick).toHaveBeenCalledTimes(2);

    await app.close();
    apps = [];
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 3);
    expect(runTick).toHaveBeenCalledTimes(2);
  });

  it('prunes expired checks at startup and every 24 hours', async () => {
    vi.useFakeTimers();
    const runTick = vi.fn(async () => null);
    const monitorId = seedMonitor();
    seedCheck(monitorId, RETENTION_MS + 60_000);
    seedCheck(monitorId, 60_000);

    const app = await createApp(runTick);
    await app.init();
    await vi.advanceTimersByTimeAsync(0);

    expect(db.select().from(checks).all()).toHaveLength(1);

    seedCheck(monitorId, RETENTION_MS + 60_000);
    await vi.advanceTimersByTimeAsync(PRUNE_INTERVAL_MS);
    expect(db.select().from(checks).all()).toHaveLength(1);
  });

  it('logs tick errors without throwing', async () => {
    vi.useFakeTimers();
    const runTick = vi.fn(async () => {
      throw new Error('db unavailable');
    });
    const app = await createApp(runTick);

    await app.init();
    await expect(vi.advanceTimersByTimeAsync(0)).resolves.toBeDefined();
    expect(runTick).toHaveBeenCalledTimes(1);
  });
});
