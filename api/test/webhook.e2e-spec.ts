import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDrizzleToken } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  webhookDeliverySchema,
  webhookSchema,
} from '@perch/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../src/bootstrap.js';
import type { Database } from '../src/db/database.js';
import { webhookDeliveries } from '../src/db/schema.js';
import { WebhookDeliveriesService } from '../src/webhooks/webhook-deliveries.service.js';
import { WebhookService } from '../src/webhooks/webhook.service.js';

const BASE_ENV = {
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'correct-horse-battery',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
  APP_URL: 'http://localhost:3000',
};
const ORIGIN = BASE_ENV.APP_URL;
const WEBHOOK_URL = 'https://hooks.example.com/perch?token=secret';

const originalEnv = { ...process.env };
const dataDir = mkdtempSync(join(tmpdir(), 'perch-webhook-e2e-'));
Object.assign(process.env, BASE_ENV, { DATA_DIR: dataDir });
const { AppModule } = await import('../src/app.module.js');

describe('Webhook (e2e)', () => {
  let app: NestExpressApplication;
  let cookie: string;
  let db: Database;
  let webhookService: WebhookService;
  let deliveriesService: WebhookDeliveriesService;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = moduleFixture.get<Database>(getDrizzleToken());
    webhookService = moduleFixture.get(WebhookService);
    deliveriesService = moduleFixture.get(WebhookDeliveriesService);
    webhookService.update({ url: null });
    db.delete(webhookDeliveries).run();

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

  function patchWebhook(body: unknown) {
    return http()
      .patch('/api/webhook')
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send(body);
  }

  it('requires a session', async () => {
    await http().get('/api/webhook').expect(401);
    await http()
      .patch('/api/webhook')
      .set('Origin', ORIGIN)
      .send({ url: WEBHOOK_URL })
      .expect(401);
    await http().get('/api/webhook/deliveries').expect(401);
    await http().get('/api/webhook/deliveries/1').expect(401);
  });

  it('serves the old settings endpoint no more', async () => {
    await http().get('/api/settings').set('Cookie', cookie).expect(404);
  });

  it('reads webhooks disabled by default', async () => {
    const response = await http()
      .get('/api/webhook')
      .set('Cookie', cookie)
      .expect(200);
    const webhook = webhookSchema.parse(response.body);
    expect(webhook.url).toBeNull();
    expect(webhook.enabled).toBe(false);
    expect(webhook.createdAt).toEqual(expect.any(String));
    expect(webhook.updatedAt).toEqual(expect.any(String));
  });

  it('saves, trims, and auto-enables the webhook URL', async () => {
    const saved = await patchWebhook({ url: `  ${WEBHOOK_URL}  ` }).expect(200);
    expect(webhookSchema.parse(saved.body)).toMatchObject({
      url: WEBHOOK_URL,
      enabled: true,
    });

    const read = await http()
      .get('/api/webhook')
      .set('Cookie', cookie)
      .expect(200);
    expect(read.body).toMatchObject({ url: WEBHOOK_URL, enabled: true });
  });

  it.each([
    ['empty string', ''],
    ['null', null],
  ])('clears the webhook URL and disables delivery with %s', async (_name, url) => {
    await patchWebhook({ url: WEBHOOK_URL }).expect(200);

    const cleared = await patchWebhook({ url }).expect(200);
    expect(webhookSchema.parse(cleared.body)).toMatchObject({
      url: null,
      enabled: false,
    });
  });

  it('disables and re-enables without deleting the saved URL', async () => {
    await patchWebhook({ url: WEBHOOK_URL }).expect(200);

    const disabled = await patchWebhook({ enabled: false }).expect(200);
    expect(webhookSchema.parse(disabled.body)).toMatchObject({
      url: WEBHOOK_URL,
      enabled: false,
    });

    const read = await http()
      .get('/api/webhook')
      .set('Cookie', cookie)
      .expect(200);
    expect(read.body).toMatchObject({ url: WEBHOOK_URL, enabled: false });

    const enabled = await patchWebhook({ enabled: true }).expect(200);
    expect(webhookSchema.parse(enabled.body)).toMatchObject({
      url: WEBHOOK_URL,
      enabled: true,
    });
  });

  it('rejects enabling without a saved URL', async () => {
    await patchWebhook({ enabled: true }).expect(400);
    await patchWebhook({ url: null, enabled: true }).expect(400);
  });

  it.each([
    ['non-http URL', { url: 'ftp://example.com/hook' }],
    ['invalid URL', { url: 'not a url' }],
    ['URL over 2048 characters', { url: `https://example.com/${'a'.repeat(2048)}` }],
    ['unknown field', { url: null, extra: true }],
    ['empty update', {}],
    ['non-boolean enabled', { enabled: 'yes' }],
  ])('rejects %s', async (_name, body) => {
    await patchWebhook(body).expect(400);
  });

  it('returns delivery summaries and payload details', async () => {
    const empty = await http()
      .get('/api/webhook/deliveries')
      .set('Cookie', cookie)
      .expect(200);
    expect(empty.body).toEqual([]);

    deliveriesService.record({
      monitorId: 7,
      monitorName: 'Website',
      monitorUrl: 'https://example.com',
      event: 'down',
      outcome: 'delivered',
      httpStatus: 204,
      durationMs: 42,
      error: null,
      attemptedAt: new Date('2026-12-30T12:00:00.000Z'),
      payload: {
        event: 'down',
        monitor: { id: 7, name: 'Website', url: 'https://example.com' },
        checkedAt: '2026-12-30T11:59:59.000Z',
        statusCode: 503,
        latencyMs: 420,
        error: 'HTTP 503',
        consecutiveFailures: 3,
        url: 'http://localhost:3000/monitors/7',
      },
    });

    const list = await http()
      .get('/api/webhook/deliveries')
      .set('Cookie', cookie)
      .expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({
      event: 'down',
      outcome: 'delivered',
      httpStatus: 204,
      durationMs: 42,
    });
    expect(list.body[0]).not.toHaveProperty('payload');

    const detail = await http()
      .get(`/api/webhook/deliveries/${list.body[0].id}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(webhookDeliverySchema.parse(detail.body).payload).toMatchObject({
      event: 'down',
      monitor: { id: 7, name: 'Website' },
    });
  });

  it('returns 404 for an unknown delivery', async () => {
    await http()
      .get('/api/webhook/deliveries/999')
      .set('Cookie', cookie)
      .expect(404);
  });
});
