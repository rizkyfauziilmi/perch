import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDrizzleToken } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { monitorDetailSchema, monitorSchema } from '@perch/shared';
import type { MonitorInput } from '@perch/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../src/bootstrap.js';
import type { Database } from '../src/db/database.js';
import { checks } from '../src/db/schema.js';

const BASE_ENV = {
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'correct-horse-battery',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
  APP_URL: 'http://localhost:3000',
};
const ORIGIN = BASE_ENV.APP_URL;

const originalEnv = { ...process.env };
const dataDir = mkdtempSync(join(tmpdir(), 'perch-monitors-e2e-'));
Object.assign(process.env, BASE_ENV, { DATA_DIR: dataDir });
const { AppModule } = await import('../src/app.module.js');

const MONITOR_INPUT: MonitorInput = {
  name: 'Website',
  url: 'https://example.com',
  enabled: true,
};

describe('Monitors (e2e)', () => {
  let app: NestExpressApplication;
  let cookie: string;
  let db: Database;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = moduleFixture.get<Database>(getDrizzleToken());

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: BASE_ENV.ADMIN_EMAIL, password: BASE_ENV.ADMIN_PASSWORD })
      .expect(200);
    const setCookie = login.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    cookie = cookies[0]!.split(';')[0]!;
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

  function http() {
    return request(app.getHttpServer());
  }

  function postMonitor(body: unknown) {
    return http()
      .post('/api/monitors')
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send(body);
  }

  it('protects monitor endpoints and keeps the api prefix global', async () => {
    await http().get('/api/monitors').expect(401);
    await http().get('/api/monitors/1').expect(401);
    await http()
      .post('/api/monitors')
      .set('Origin', ORIGIN)
      .send(MONITOR_INPUT)
      .expect(401);

    await http().get('/monitors').set('Cookie', cookie).expect(404);
    await http().get('/').expect(200).expect('Hello World!');
  });

  it('rejects mutation without a matching origin', async () => {
    await http()
      .post('/api/monitors')
      .set('Cookie', cookie)
      .set('Origin', 'https://evil.example.com')
      .send(MONITOR_INPUT)
      .expect(403);
  });

  it('creates, lists, reads, updates, and deletes a monitor', async () => {
    const createdResponse = await postMonitor(MONITOR_INPUT).expect(201);
    const created = monitorSchema.parse(createdResponse.body);
    expect(created).toMatchObject({
      ...MONITOR_INPUT,
      status: 'pending',
      consecutiveFailures: 0,
      lastCheckedAt: null,
      lastLatencyMs: null,
      uptime24h: null,
      uptime7d: null,
    });

    const list = await http()
      .get('/api/monitors')
      .set('Cookie', cookie)
      .expect(200);
    expect(Array.isArray(list.body)).toBe(true);
    expect(
      list.body.map((monitor: { id: number }) => monitor.id),
    ).toContain(created.id);
    for (const monitor of list.body) {
      monitorSchema.parse(monitor);
    }

    const detailResponse = await http()
      .get(`/api/monitors/${created.id}`)
      .set('Cookie', cookie)
      .expect(200);
    const detail = monitorDetailSchema.parse(detailResponse.body);
    expect(detail.checks).toEqual([]);

    const updatedResponse = await http()
      .patch(`/api/monitors/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({ name: 'Renamed', enabled: false })
      .expect(200);
    const updated = monitorSchema.parse(updatedResponse.body);
    expect(updated).toMatchObject({
      id: created.id,
      name: 'Renamed',
      url: MONITOR_INPUT.url,
      enabled: false,
    });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.updatedAt).getTime(),
    );

    await http()
      .delete(`/api/monitors/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({})
      .expect(204);
    await http()
      .get(`/api/monitors/${created.id}`)
      .set('Cookie', cookie)
      .expect(404);
  });

  it('deletes checks together with the monitor', async () => {
    const createdResponse = await postMonitor(MONITOR_INPUT).expect(201);
    const created = monitorSchema.parse(createdResponse.body);
    db.insert(checks)
      .values({
        monitorId: created.id,
        ok: true,
        statusCode: 200,
        latencyMs: 42,
      })
      .run();

    await http()
      .delete(`/api/monitors/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({})
      .expect(204);

    expect(db.select().from(checks).all()).toEqual([]);
  });

  it('validates create and update bodies', async () => {
    for (const body of [
      {},
      { ...MONITOR_INPUT, url: 'ftp://example.com' },
      { ...MONITOR_INPUT, url: 'not a url' },
      { ...MONITOR_INPUT, name: '' },
      { ...MONITOR_INPUT, name: 'x'.repeat(101) },
      { ...MONITOR_INPUT, extra: true },
    ]) {
      await postMonitor(body).expect(400);
    }

    const createdResponse = await postMonitor(MONITOR_INPUT).expect(201);
    const created = monitorSchema.parse(createdResponse.body);

    for (const body of [
      {},
      { name: '' },
      { url: 'ftp://example.com' },
      { enabled: 'yes' },
      { extra: true },
    ]) {
      await http()
        .patch(`/api/monitors/${created.id}`)
        .set('Cookie', cookie)
        .set('Origin', ORIGIN)
        .send(body)
        .expect(400);
    }
  });

  it('rejects invalid ids and returns 404 for unknown monitors', async () => {
    for (const id of ['abc', '0', '1.5', '-1']) {
      await http()
        .get(`/api/monitors/${id}`)
        .set('Cookie', cookie)
        .expect(400);
    }

    await http().get('/api/monitors/999').set('Cookie', cookie).expect(404);
    await http()
      .patch('/api/monitors/999')
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({ name: 'Nope' })
      .expect(404);
    await http()
      .delete('/api/monitors/999')
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({})
      .expect(404);
  });
});
