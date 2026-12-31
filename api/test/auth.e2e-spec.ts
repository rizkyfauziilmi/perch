import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_CONFIG,
  configSchema,
  toAppConfig,
  type AppConfig,
} from '../src/config.js';
import { configureApp } from '../src/bootstrap.js';

const BASE_ENV = {
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'correct-horse-battery',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
  APP_URL: 'http://localhost:3000',
};
const ORIGIN = BASE_ENV.APP_URL;

const originalEnv = { ...process.env };
const dataDir = mkdtempSync(join(tmpdir(), 'perch-auth-e2e-'));
Object.assign(process.env, BASE_ENV, { DATA_DIR: dataDir });
const { AppModule } = await import('../src/app.module.js');
const baseAppConfig = toAppConfig(
  configSchema.parse({ ...BASE_ENV, DATA_DIR: dataDir }),
);

describe('Auth (e2e)', () => {
  let apps: NestExpressApplication[] = [];

  async function createApp(
    configOverrides?: Partial<AppConfig>,
  ): Promise<NestExpressApplication> {
    let builder: TestingModuleBuilder = Test.createTestingModule({
      imports: [AppModule],
    });
    if (configOverrides) {
      builder = builder
        .overrideProvider(APP_CONFIG)
        .useValue({ ...baseAppConfig, ...configOverrides });
    }
    const moduleFixture = await builder.compile();
    const app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    apps.push(app);
    return app;
  }

  function loginRequest(
    app: NestExpressApplication,
    email = BASE_ENV.ADMIN_EMAIL,
    password = BASE_ENV.ADMIN_PASSWORD,
  ) {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password });
  }

  function getSetCookie(response: request.Response): string {
    const header = response.headers['set-cookie'];
    const cookies = Array.isArray(header) ? header : header ? [header] : [];
    expect(cookies.length).toBeGreaterThan(0);
    return cookies[0]!;
  }

  function cookiePair(setCookie: string): string {
    return setCookie.split(';')[0]!;
  }

  beforeEach(() => {
    apps = [];
  });

  afterEach(async () => {
    for (const app of apps) {
      await app.close();
    }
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

  it('keeps health public and protects auth/me', async () => {
    const app = await createApp();
    await request(app.getHttpServer()).get('/api/health').expect(200);
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('sets an HttpOnly session cookie on valid login', async () => {
    const app = await createApp();
    const response = await loginRequest(app).expect(200);
    expect(response.body).toEqual({ email: BASE_ENV.ADMIN_EMAIL });

    const cookie = getSetCookie(response);
    expect(cookie).toContain('perch_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=604800');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Secure');

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookiePair(cookie))
      .expect(200);
    expect(me.body).toEqual({ email: BASE_ENV.ADMIN_EMAIL });
  });

  it('adds Secure when APP_URL is https', async () => {
    const app = await createApp({
      appUrl: 'https://perch.example.com',
      appOrigin: 'https://perch.example.com',
      secureCookie: true,
    });
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://perch.example.com')
      .send({ email: BASE_ENV.ADMIN_EMAIL, password: BASE_ENV.ADMIN_PASSWORD })
      .expect(200);
    expect(getSetCookie(response)).toContain('Secure');
  });

  it('rejects wrong credentials without setting a cookie', async () => {
    const app = await createApp();
    const response = await loginRequest(
      app,
      BASE_ENV.ADMIN_EMAIL,
      'wrong-password-123',
    ).expect(401);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects invalid login bodies', async () => {
    const app = await createApp();
    for (const body of [
      {},
      { email: 'not-an-email', password: 'secret' },
      { email: BASE_ENV.ADMIN_EMAIL, password: 123 },
      { email: BASE_ENV.ADMIN_EMAIL, password: 'secret', extra: true },
    ]) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', ORIGIN)
        .send(body)
        .expect(400);
    }
  });

  it('rejects tampered cookies', async () => {
    const app = await createApp();
    const login = await loginRequest(app).expect(200);
    const cookie = cookiePair(getSetCookie(login));
    const tampered = `${cookie.slice(0, -1)}${cookie.endsWith('a') ? 'b' : 'a'}`;
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', tampered)
      .expect(401);
  });

  it('requires JSON and a trusted origin for mutating requests', async () => {
    const app = await createApp();

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://evil.example')
      .send({ email: BASE_ENV.ADMIN_EMAIL, password: BASE_ENV.ADMIN_PASSWORD })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: BASE_ENV.ADMIN_EMAIL, password: BASE_ENV.ADMIN_PASSWORD })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'text/plain')
      .send('email=x')
      .expect(415);
  });

  it('clears the cookie on logout while old tokens stay stateless', async () => {
    const app = await createApp();
    const login = await loginRequest(app).expect(200);
    const cookie = cookiePair(getSetCookie(login));

    const logout = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send({})
      .expect(204);
    const cleared = getSetCookie(logout);
    expect(cleared).toContain('perch_session=;');
    expect(cleared).toContain('Max-Age=0');

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
  });

  it('allows logout without an existing cookie', async () => {
    const app = await createApp();
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', ORIGIN)
      .send({})
      .expect(204);
  });

  it('rate limits login attempts', async () => {
    const app = await createApp();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await loginRequest(app, BASE_ENV.ADMIN_EMAIL, 'wrong-password-123').expect(401);
    }
    await loginRequest(app, BASE_ENV.ADMIN_EMAIL, 'wrong-password-123').expect(429);
  });

  it('invalidates old tokens when ADMIN_PASSWORD changes', async () => {
    const first = await createApp();
    const login = await loginRequest(first).expect(200);
    const cookie = cookiePair(getSetCookie(login));

    const second = await createApp({ adminPassword: 'another-password-123' });
    await request(first.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
    await request(second.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(401);
  });
});
