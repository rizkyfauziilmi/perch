import { createHmac } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config.js';
import {
  ADMIN_ID,
  AuthService,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from './auth.service.js';

const baseConfig: AppConfig = {
  adminEmail: 'admin@example.com',
  adminPassword: 'correct-horse-battery',
  sessionSecret: '0123456789abcdef0123456789abcdef',
  appUrl: 'http://localhost:3000',
  appOrigin: 'http://localhost:3000',
  secureCookie: false,
  dataDir: '/data',
};

function createService(
  overrides: Partial<AppConfig> = {},
  jwtSecret = overrides.sessionSecret ?? baseConfig.sessionSecret,
): AuthService {
  const config = { ...baseConfig, ...overrides };
  return new AuthService(config, new JwtService({ secret: jwtSecret }));
}

function credentialVersion(config: AppConfig): string {
  return createHmac('sha256', config.sessionSecret)
    .update(`${config.adminEmail}\0${config.adminPassword}`)
    .digest('base64url');
}

describe('AuthService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('verifies the configured credentials only', () => {
    const service = createService();
    expect(service.verifyCredentials(baseConfig.adminEmail, baseConfig.adminPassword)).toBe(true);
    expect(service.verifyCredentials(baseConfig.adminEmail, 'wrong-password-123')).toBe(false);
    expect(service.verifyCredentials('other@example.com', baseConfig.adminPassword)).toBe(false);
  });

  it('signs and verifies a session token', async () => {
    const service = createService();
    const token = await service.signToken();
    await expect(service.verifyToken(token)).resolves.toEqual({
      id: ADMIN_ID,
      email: baseConfig.adminEmail,
    });
  });

  it('rejects tampered tokens', async () => {
    const service = createService();
    const token = await service.signToken();
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    await expect(service.verifyToken(tampered)).resolves.toBeNull();
  });

  it('rejects expired tokens', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const service = createService();
    const token = await service.signToken();
    vi.setSystemTime(new Date('2026-01-09T00:00:00.000Z'));
    await expect(service.verifyToken(token)).resolves.toBeNull();
  });

  it('rejects tokens signed with another secret', async () => {
    const signer = createService();
    const token = await signer.signToken();
    const verifier = createService(
      {},
      'ffffffffffffffffffffffffffffffff',
    );
    await expect(verifier.verifyToken(token)).resolves.toBeNull();
  });

  it('invalidates tokens when credentials change', async () => {
    const token = await createService().signToken();
    await expect(
      createService({ adminPassword: 'another-password-123' }).verifyToken(token),
    ).resolves.toBeNull();
    await expect(
      createService({ adminEmail: 'other@example.com' }).verifyToken(token),
    ).resolves.toBeNull();
  });

  it.each([
    ['issuer', { issuer: 'other' }],
    ['audience', { audience: 'other-web' }],
    ['algorithm', { algorithm: 'HS384' as const }],
  ])('rejects tokens with the wrong %s', async (_name, overrides) => {
    const service = createService();
    const token = await new JwtService({ secret: baseConfig.sessionSecret }).signAsync(
      {
        sub: ADMIN_ID,
        email: baseConfig.adminEmail,
        pwv: credentialVersion(baseConfig),
      },
      {
        expiresIn: 3600,
        algorithm: 'HS256',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        ...overrides,
      },
    );
    await expect(service.verifyToken(token)).resolves.toBeNull();
  });
});
