import type {
  Webhook,
  WebhookDelivery,
  WebhookDeliverySummary,
  WebhookUpdateInput,
} from '@perch/shared'
import { apiFetch } from './client'

export function getWebhook(): Promise<Webhook> {
  return apiFetch<Webhook>('/api/webhook')
}

export function updateWebhook(input: WebhookUpdateInput): Promise<Webhook> {
  return apiFetch<Webhook>('/api/webhook', {
    method: 'PATCH',
    body: input,
  })
}

export function listWebhookDeliveries(): Promise<WebhookDeliverySummary[]> {
  return apiFetch<WebhookDeliverySummary[]>('/api/webhook/deliveries')
}

export function getWebhookDelivery(id: number): Promise<WebhookDelivery> {
  return apiFetch<WebhookDelivery>(`/api/webhook/deliveries/${id}`)
}
