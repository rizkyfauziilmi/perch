import { HttpClientModule } from '@nestjs/http-client';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { WebhookModule } from '../webhooks/webhook.module.js';
import { AlertService } from './alert.service.js';

@Module({
  imports: [
    AuthModule,
    WebhookModule,
    HttpClientModule.register({ name: 'webhook' }),
  ],
  providers: [AlertService],
  exports: [AlertService],
})
export class AlertModule {}
