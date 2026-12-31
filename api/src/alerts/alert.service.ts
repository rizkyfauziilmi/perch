import {
  HttpClient,
  HttpTimeoutError,
  InjectHttpClient,
} from '@nestjs/http-client';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { WEBHOOK_ERROR_MAX_LENGTH } from '@perch/shared';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { WebhookDeliveriesService } from '../webhooks/webhook-deliveries.service.js';
import { WebhookService } from '../webhooks/webhook.service.js';
import {
  buildAlertPayload,
  type AlertTransition,
} from './alert-payload.js';
import { postWebhook } from './webhook.js';

function errorReason(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown error';
  }
  if (error instanceof HttpTimeoutError) {
    return 'timed out';
  }
  const cause = error.cause as { code?: unknown } | undefined;
  if (typeof cause?.code === 'string') {
    return cause.code;
  }
  return error.name;
}

function truncateError(error: string): string {
  return error.slice(0, WEBHOOK_ERROR_MAX_LENGTH);
}

@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);

  constructor(
    private readonly webhooks: WebhookService,
    private readonly deliveries: WebhookDeliveriesService,
    @Inject(APP_CONFIG) private readonly config: Pick<AppConfig, 'appUrl'>,
    @InjectHttpClient('webhook') private readonly http: HttpClient,
  ) {}

  dispatch(transition: AlertTransition): void {
    void this.deliver(transition);
  }

  private async deliver(transition: AlertTransition): Promise<void> {
    let webhookUrl: string | null;
    try {
      webhookUrl = this.webhooks.getActiveUrl();
    } catch (error) {
      this.logger.warn(
        `Could not read webhook configuration for monitor ${transition.monitor.id} (${transition.event}): ${errorReason(error)}`,
      );
      return;
    }
    if (!webhookUrl) {
      return;
    }

    const payload = buildAlertPayload(transition, this.config.appUrl);
    const attemptedAt = new Date();
    const startedAt = Date.now();
    let httpStatus: number | null = null;
    let outcome: 'delivered' | 'failed' = 'failed';
    let error: string | null = null;

    try {
      const response = await postWebhook(this.http, webhookUrl, payload);
      httpStatus = response.status;
      void response.data.body?.cancel().catch(() => {});

      if (response.ok) {
        outcome = 'delivered';
      } else {
        error = `HTTP ${response.status}`;
        this.logger.warn(
          `Webhook delivery failed for monitor ${transition.monitor.id} (${transition.event}): ${error}`,
        );
      }
    } catch (caught) {
      error = truncateError(errorReason(caught));
      this.logger.warn(
        `Webhook delivery failed for monitor ${transition.monitor.id} (${transition.event}): ${error}`,
      );
    }

    try {
      this.deliveries.record({
        monitorId: transition.monitor.id,
        monitorName: transition.monitor.name,
        monitorUrl: transition.monitor.url,
        event: transition.event,
        outcome,
        httpStatus,
        durationMs: Math.max(0, Math.round(Date.now() - startedAt)),
        error,
        attemptedAt,
        payload,
      });
    } catch (recordError) {
      this.logger.warn(
        `Could not record webhook delivery for monitor ${transition.monitor.id} (${transition.event}): ${errorReason(recordError)}`,
      );
    }
  }
}
