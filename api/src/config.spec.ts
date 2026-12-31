import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import {
  appConfigFromConfigService,
  configSchema,
  toAppConfig,
  type EnvConfig,
} from './config.js';

const validEnv = {
  ADMIN_EMAIL: ' Admin@Example.com ',
  ADMIN_PASSWORD: 'correct-horse-battery',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
  APP_URL: 'https://perch.example.com/monitors',
};

describe('configSchema', () => {
  it('parses and normalizes env values', () => {
    const parsed = configSchema.parse({ ...validEnv, DATA_DIR: '/tmp/perch' });
    expect(parsed).toEqual({
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: validEnv.ADMIN_PASSWORD,
      SESSION_SECRET: validEnv.SESSION_SECRET,
      APP_URL: validEnv.APP_URL,
      DATA_DIR: '/tmp/perch',
    });
  });

  it('defaults DATA_DIR', () => {
    expect(configSchema.parse(validEnv).DATA_DIR).toBe('/data');
  });

  it('accepts a short non-empty ADMIN_PASSWORD', () => {
    expect(
      configSchema.parse({ ...validEnv, ADMIN_PASSWORD: 'short' }).ADMIN_PASSWORD,
    ).toBe('short');
  });

  it.each([
    ['missing ADMIN_EMAIL', { ...validEnv, ADMIN_EMAIL: undefined }, 'ADMIN_EMAIL'],
    ['invalid ADMIN_EMAIL', { ...validEnv, ADMIN_EMAIL: 'nope' }, 'ADMIN_EMAIL'],
    ['empty ADMIN_PASSWORD', { ...validEnv, ADMIN_PASSWORD: '' }, 'ADMIN_PASSWORD'],
    ['short SESSION_SECRET', { ...validEnv, SESSION_SECRET: 'too-short' }, 'SESSION_SECRET'],
    ['invalid APP_URL', { ...validEnv, APP_URL: 'not a url' }, 'APP_URL'],
    ['non-http APP_URL', { ...validEnv, APP_URL: 'ftp://example.com' }, 'APP_URL'],
  ])('rejects %s', (_name, env, field) => {
    const result = configSchema.safeParse(env);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.message).toContain(field);
    }
  });

  it('does not leak secret values in validation errors', () => {
    const result = configSchema.safeParse({
      ...validEnv,
      ADMIN_PASSWORD: 'super-secret-password',
      SESSION_SECRET: 'too-short-secret',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.message).toContain('SESSION_SECRET');
      expect(result.error.message).not.toContain('super-secret-password');
      expect(result.error.message).not.toContain('too-short-secret');
    }
  });
});

describe('toAppConfig', () => {
  it('derives the origin and cookie security from APP_URL', () => {
    const config = toAppConfig(
      configSchema.parse({ ...validEnv, DATA_DIR: '/tmp/perch' }),
    );
    expect(config).toEqual({
      adminEmail: 'admin@example.com',
      adminPassword: validEnv.ADMIN_PASSWORD,
      sessionSecret: validEnv.SESSION_SECRET,
      appUrl: validEnv.APP_URL,
      appOrigin: 'https://perch.example.com',
      secureCookie: true,
      dataDir: '/tmp/perch',
    });
  });

  it('allows http URLs without Secure cookies', () => {
    const parsed = configSchema.parse({
      ...validEnv,
      APP_URL: 'http://localhost:3000',
    });
    const config = toAppConfig(parsed);
    expect(config.appOrigin).toBe('http://localhost:3000');
    expect(config.secureCookie).toBe(false);
  });

  it('reads values from ConfigService', () => {
    const parsed = configSchema.parse({ ...validEnv, DATA_DIR: '/tmp/perch' });
    const config = appConfigFromConfigService(
      new ConfigService<EnvConfig, true>(parsed),
    );
    expect(config).toEqual(toAppConfig(parsed));
  });
});
