import type { HttpClient, HttpResponse } from '@nestjs/http-client';
import type { AlertWebhookPayload } from './alert-payload.js';

export const ALERT_WEBHOOK_TIMEOUT_MS = 5_000;

export function postWebhook(
  http: HttpClient,
  url: string,
  payload: AlertWebhookPayload,
): Promise<HttpResponse<Response>> {
  return http.post<Response>(url, {
    json: payload,
    responseType: 'response',
    timeout: ALERT_WEBHOOK_TIMEOUT_MS,
    retry: false,
    throwOnHttpError: false,
    redirect: 'manual',
  });
}
