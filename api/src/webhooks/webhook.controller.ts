import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  webhookUpdateSchema,
  type Webhook,
  type WebhookDelivery,
  type WebhookDeliverySummary,
  type WebhookUpdateInput,
} from '@perch/shared';
import { WebhookDeliveriesService } from './webhook-deliveries.service.js';
import { WebhookService } from './webhook.service.js';

@Controller('webhook')
export class WebhookController {
  constructor(
    private readonly webhookService: WebhookService,
    private readonly deliveriesService: WebhookDeliveriesService,
  ) {}

  @Get()
  get(): Webhook {
    return this.webhookService.get();
  }

  @Patch()
  update(
    @Body({ schema: webhookUpdateSchema }) body: WebhookUpdateInput,
  ): Webhook {
    return this.webhookService.update(body);
  }

  @Get('deliveries')
  listDeliveries(): WebhookDeliverySummary[] {
    return this.deliveriesService.list();
  }

  @Get('deliveries/:id')
  getDelivery(@Param('id', ParseIntPipe) id: number): WebhookDelivery {
    return this.deliveriesService.get(id);
  }
}
