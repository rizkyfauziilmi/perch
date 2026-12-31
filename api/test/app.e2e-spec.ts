import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, it, expect } from 'vitest';
import { configureApp } from './../src/bootstrap.js';

const originalEnv = { ...process.env };
const dataDir = mkdtempSync(join(tmpdir(), 'perch-e2e-'));
Object.assign(process.env, {
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'correct-horse-battery',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
  APP_URL: 'http://localhost:3000',
  DATA_DIR: dataDir,
});
const { AppModule } = await import('./../src/app.module.js');

describe('AppController (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/api/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect((response) => {
        expect(response.body.status).toBe('ok');
        expect(response.body.details.database.status).toBe('up');
      })
      .expect(() => {
        expect(existsSync(join(dataDir, 'perch.db'))).toBe(true);
      });
  });

  afterEach(async () => {
    await app.close();
  });

  afterAll(() => {
    rmSync(dataDir, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, originalEnv);
  });
});
