import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  WEBHOOK_DELIVERY_LIMIT,
  webhookPayloadSchema,
  type WebhookDelivery,
  type WebhookDeliveryOutcome,
  type WebhookDeliverySummary,
  type WebhookEvent,
  type WebhookPayload,
} from '@perch/shared';
import { desc, eq, notInArray } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import {
  webhookDeliveries,
  type WebhookDeliveryRow,
} from '../db/schema.js';
import { WebhookService } from './webhook.service.js';

const WEBHOOK_ID = 1;

export interface RecordWebhookDeliveryInput {
  monitorId: number;
  monitorName: string;
  monitorUrl: string;
  event: WebhookEvent;
  outcome: WebhookDeliveryOutcome;
  httpStatus: number | null;
  durationMs: number;
  error: string | null;
  attemptedAt: Date;
  payload: WebhookPayload;
}

function toSummary(row: WebhookDeliveryRow): WebhookDeliverySummary {
  return {
    id: row.id,
    event: row.event,
    monitor: {
      id: row.monitorId,
      name: row.monitorName,
      url: row.monitorUrl,
    },
    outcome: row.outcome,
    httpStatus: row.httpStatus,
    durationMs: row.durationMs,
    error: row.error,
    attemptedAt: row.attemptedAt.toISOString(),
  };
}

function toDelivery(row: WebhookDeliveryRow): WebhookDelivery {
  return {
    ...toSummary(row),
    payload: webhookPayloadSchema.parse(JSON.parse(row.payload) as unknown),
  };
}

@Injectable()
export class WebhookDeliveriesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly webhooks: WebhookService,
  ) {}

  record(input: RecordWebhookDeliveryInput): void {
    this.webhooks.ensureRow();
    const [inserted] = this.db
      .insert(webhookDeliveries)
      .values({
        webhookId: WEBHOOK_ID,
        monitorId: input.monitorId,
        monitorName: input.monitorName,
        monitorUrl: input.monitorUrl,
        event: input.event,
        outcome: input.outcome,
        httpStatus: input.httpStatus,
        durationMs: input.durationMs,
        error: input.error,
        attemptedAt: input.attemptedAt,
        payload: JSON.stringify(input.payload),
      })
      .returning({ id: webhookDeliveries.id })
      .all();

    if (!inserted) {
      throw new Error('Webhook delivery was not inserted');
    }

    const keep = this.db
      .select({ id: webhookDeliveries.id })
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.webhookId, WEBHOOK_ID))
      .orderBy(
        desc(webhookDeliveries.attemptedAt),
        desc(webhookDeliveries.id),
      )
      .limit(WEBHOOK_DELIVERY_LIMIT)
      .all();

    if (keep.length === WEBHOOK_DELIVERY_LIMIT) {
      this.db
        .delete(webhookDeliveries)
        .where(
          notInArray(
            webhookDeliveries.id,
            keep.map((row) => row.id),
          ),
        )
        .run();
    }
  }

  list(): WebhookDeliverySummary[] {
    this.webhooks.ensureRow();
    return this.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.webhookId, WEBHOOK_ID))
      .orderBy(
        desc(webhookDeliveries.attemptedAt),
        desc(webhookDeliveries.id),
      )
      .limit(WEBHOOK_DELIVERY_LIMIT)
      .all()
      .map(toSummary);
  }

  get(id: number): WebhookDelivery {
    this.webhooks.ensureRow();
    const row = this.db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.id, id))
      .get();
    if (!row) {
      throw new NotFoundException('Webhook delivery not found');
    }
    return toDelivery(row);
  }
}
