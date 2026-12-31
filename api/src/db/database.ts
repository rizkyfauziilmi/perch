import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.js';

export type Database = BetterSQLite3Database<typeof schema>;

export function openDatabase(dataDir = process.env.DATA_DIR ?? '/data'): Database {
  mkdirSync(dataDir, { recursive: true });

  const sqlite = new Database(join(dataDir, 'perch.db'));
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('foreign_keys = ON');

  const db = drizzle(sqlite, { schema });
  migrate(db, {
    migrationsFolder: join(import.meta.dirname, '..', '..', 'drizzle'),
  });

  return db;
}
