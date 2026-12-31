import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'drizzle-kit';

for (const envFile of ['.env', '../.env']) {
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}

const dataDir = resolve(process.env.DATA_DIR ?? '/data');
if (process.argv.some((arg) => arg === 'migrate' || arg === 'push')) {
  mkdirSync(dataDir, { recursive: true });
}

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: join(dataDir, 'perch.db'),
  },
});
