import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';

export const configSchema = z.object({
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  ADMIN_PASSWORD: z.string().min(1, 'Admin password is required'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  APP_URL: z.url({ protocol: /^https?$/ }),
  DATA_DIR: z.string().min(1).default('/data'),
});

export type EnvConfig = z.infer<typeof configSchema>;

export interface AppConfig {
  adminEmail: string;
  adminPassword: string;
  sessionSecret: string;
  appUrl: string;
  appOrigin: string;
  secureCookie: boolean;
  dataDir: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export function toAppConfig(env: EnvConfig): AppConfig {
  const appUrl = new URL(env.APP_URL);
  return {
    adminEmail: env.ADMIN_EMAIL,
    adminPassword: env.ADMIN_PASSWORD,
    sessionSecret: env.SESSION_SECRET,
    appUrl: env.APP_URL,
    appOrigin: appUrl.origin,
    secureCookie: appUrl.protocol === 'https:',
    dataDir: env.DATA_DIR,
  };
}

export function appConfigFromConfigService(
  config: ConfigService<EnvConfig, true>,
): AppConfig {
  return toAppConfig({
    ADMIN_EMAIL: config.get('ADMIN_EMAIL', { infer: true }),
    ADMIN_PASSWORD: config.get('ADMIN_PASSWORD', { infer: true }),
    SESSION_SECRET: config.get('SESSION_SECRET', { infer: true }),
    APP_URL: config.get('APP_URL', { infer: true }),
    DATA_DIR: config.get('DATA_DIR', { infer: true }),
  });
}
