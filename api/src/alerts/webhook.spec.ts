import { HttpClient, HttpNetworkError } from '@nestjs/http-client';
import { describe, expect, it, vi } from 'vitest';
import type { AlertWebhookPayload } from './alert-payload.js';
import { postWebhook } from './webhook.js';

const payload: AlertWebhookPayload = {
  event: 'down',
  monitor: { id: 1, name: 'Website', url: 'https://example.com' },
  checkedAt: '2026-12-30T12:00:00.000Z',
  statusCode: 503,
  latencyMs: 420,
  error: 'HTTP 503',
  consecutiveFailures: 3,
  url: 'https://perch.example.com/monitors/1',
};

describe('postWebhook', () => {
  it('posts JSON once without following redirects and with a timeout signal', async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(null, { status: 204 }),
    );
    const http = new HttpClient({
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const response = await postWebhook(http, 'https://hooks.example.com/perch', payload);

    expect(response.status).toBe(204);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).href).toBe('https://hooks.example.com/perch');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('content-type')).toBe(
      'application/json',
    );
    expect(init?.body).toBe(JSON.stringify(payload));
    expect(init?.redirect).toBe('manual');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not retry network failures', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect ECONNREFUSED'), {
          code: 'ECONNREFUSED',
        }),
      });
    });
    const http = new HttpClient({
      fetch: fetchImpl as unknown as typeof fetch,
    });

    await expect(
      postWebhook(http, 'https://hooks.example.com/perch', payload),
    ).rejects.toBeInstanceOf(HttpNetworkError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
