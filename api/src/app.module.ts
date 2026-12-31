import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { CheckerModule } from './checker/checker.module.js';
import { HealthModule } from './health/health.module.js';
import { configSchema, type EnvConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { MonitorsModule } from './monitors/monitors.module.js';
import { WebhookModule } from './webhooks/webhook.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
      validationSchema: configSchema,
    }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvConfig, true>) => ({
        db: openDatabase(config.get('DATA_DIR', { infer: true })),
      }),
    }),
    AuthModule,
    CheckerModule,
    HealthModule,
    MonitorsModule,
    WebhookModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
