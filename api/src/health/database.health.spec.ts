import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HealthIndicatorService } from '@nestjs/terminus';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { DatabaseHealthIndicator } from './database.health.js';

const dirs: string[] = [];
const dbs: Database[] = [];

afterEach(() => {
  for (const db of dbs.splice(0)) {
    if (db.$client.open) {
      db.$client.close();
    }
  }
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createIndicator() {
  const dir = mkdtempSync(join(tmpdir(), 'perch-health-unit-'));
  dirs.push(dir);
  const db = openDatabase(dir);
  dbs.push(db);
  return { db, indicator: new DatabaseHealthIndicator(new HealthIndicatorService(), db) };
}

describe('DatabaseHealthIndicator', () => {
  it('reports up when the database responds', async () => {
    const { indicator } = createIndicator();
    const result = await indicator.isHealthy('database');
    expect(result.database?.status).toBe('up');
  });

  it('reports down when the database is unavailable', async () => {
    const { db, indicator } = createIndicator();
    db.$client.close();
    const result = await indicator.isHealthy('database');
    expect(result.database?.status).toBe('down');
  });
});
