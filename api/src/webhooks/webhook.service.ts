import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { Webhook, WebhookUpdateInput } from '@perch/shared';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { webhooks, type WebhookRow } from '../db/schema.js';

const WEBHOOK_ID = 1;

function toWebhookResponse(row: WebhookRow): Webhook {
  return {
    url: row.url,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  get(): Webhook {
    return toWebhookResponse(this.loadRow());
  }

  getUrl(): string | null {
    return this.loadRow().url;
  }

  getActiveUrl(): string | null {
    const row = this.loadRow();
    return row.enabled ? row.url : null;
  }

  ensureRow(): void {
    this.db
      .insert(webhooks)
      .values({ id: WEBHOOK_ID })
      .onConflictDoNothing()
      .run();
  }

  update(input: WebhookUpdateInput): Webhook {
    this.ensureRow();
    const current = this.loadRow();
    const nextUrl = input.url !== undefined ? input.url : current.url;

    if (nextUrl === null && input.enabled === true) {
      throw new BadRequestException(
        'Save a webhook URL before enabling webhook delivery',
      );
    }

    let nextEnabled: boolean;
    if (nextUrl === null) {
      nextEnabled = false;
    } else if (
      input.url !== undefined &&
      current.url === null &&
      input.enabled === undefined
    ) {
      nextEnabled = true;
    } else {
      nextEnabled =
        input.enabled !== undefined ? input.enabled : current.enabled;
    }

    const [row] = this.db
      .update(webhooks)
      .set({
        url: nextUrl,
        enabled: nextEnabled,
        updatedAt: new Date(),
      })
      .where(eq(webhooks.id, WEBHOOK_ID))
      .returning()
      .all();
    if (!row) {
      throw new Error('Webhook row is missing');
    }

    if (row.url === null) {
      this.logger.log('Webhook URL cleared');
    } else if (row.enabled !== current.enabled) {
      this.logger.log(row.enabled ? 'Webhook enabled' : 'Webhook disabled');
    } else {
      this.logger.log('Webhook updated');
    }

    return toWebhookResponse(row);
  }

  private loadRow(): WebhookRow {
    this.ensureRow();
    const row = this.db
      .select()
      .from(webhooks)
      .where(eq(webhooks.id, WEBHOOK_ID))
      .get();
    if (!row) {
      throw new Error('Webhook row is missing');
    }
    return row;
  }
}
