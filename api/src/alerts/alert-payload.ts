import type { WebhookEvent, WebhookPayload } from '@perch/shared';

export type AlertEvent = WebhookEvent;

export interface AlertTransition {
  event: AlertEvent;
  monitor: {
    id: number;
    name: string;
    url: string;
  };
  checkedAt: Date;
  statusCode: number | null;
  latencyMs: number | null;
  error: string | null;
  consecutiveFailures: number;
}

export type AlertWebhookPayload = WebhookPayload;

export function buildAlertPayload(
  transition: AlertTransition,
  appUrl: string,
): AlertWebhookPayload {
  return {
    event: transition.event,
    monitor: transition.monitor,
    checkedAt: transition.checkedAt.toISOString(),
    statusCode: transition.statusCode,
    latencyMs: transition.latencyMs,
    error: transition.error,
    consecutiveFailures: transition.consecutiveFailures,
    url: new URL(`/monitors/${transition.monitor.id}`, appUrl).toString(),
  };
}
