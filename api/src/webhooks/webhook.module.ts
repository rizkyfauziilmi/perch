import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller.js';
import { WebhookDeliveriesService } from './webhook-deliveries.service.js';
import { WebhookService } from './webhook.service.js';

@Module({
  controllers: [WebhookController],
  providers: [WebhookService, WebhookDeliveriesService],
  exports: [WebhookService, WebhookDeliveriesService],
})
export class WebhookModule {}
