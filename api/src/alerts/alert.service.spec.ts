import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HttpClient, HttpTimeoutError } from '@nestjs/http-client';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { webhookDeliveries } from '../db/schema.js';
import { WebhookDeliveriesService } from '../webhooks/webhook-deliveries.service.js';
import { WebhookService } from '../webhooks/webhook.service.js';
import type { AlertTransition } from './alert-payload.js';
import { AlertService } from './alert.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-alerts-unit-'));

interface ReceivedRequest {
  path: string;
  method: string;
  contentType: string | undefined;
  body: unknown;
}

interface Receiver {
  url: string;
  requests: ReceivedRequest[];
  waitForCount: (count: number) => Promise<void>;
  close: () => Promise<void>;
}

const transition: AlertTransition = {
  event: 'down',
  monitor: { id: 7, name: 'Website', url: 'https://example.com' },
  checkedAt: new Date('2026-12-30T12:00:00.000Z'),
  statusCode: 503,
  latencyMs: 420,
  error: 'HTTP 503',
  consecutiveFailures: 3,
};

async function startReceiver(status = 204): Promise<Receiver> {
  const requests: ReceivedRequest[] = [];
  let notify: (() => void) | null = null;
  const server: Server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      requests.push({
        path: req.url ?? '',
        method: req.method ?? '',
        contentType: req.headers['content-type'],
        body: JSON.parse(body) as unknown,
      });
      notify?.();
      notify = null;
      res.writeHead(status);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Expected TCP address');
  }
  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    waitForCount: async (count) => {
      while (requests.length < count) {
        await new Promise<void>((resolve) => {
          notify = resolve;
        });
      }
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

describe('AlertService', () => {
  let db: Database;
  let webhooks: WebhookService;
  let deliveries: WebhookDeliveriesService;
  let service: AlertService;
  let http: HttpClient;
  const receivers: Receiver[] = [];

  beforeAll(() => {
    db = openDatabase(dataDir);
    webhooks = new WebhookService(db);
    deliveries = new WebhookDeliveriesService(db, webhooks);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    webhooks.update({ url: null });
    db.delete(webhookDeliveries).run();
    http = new HttpClient();
    service = new AlertService(
      webhooks,
      deliveries,
      { appUrl: 'https://perch.example.com' },
      http,
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(receivers.splice(0).map((receiver) => receiver.close()));
  });

  it('skips requests and records nothing when disabled, and uses changes without a restart', async () => {
    const receiver = await startReceiver();
    receivers.push(receiver);

    service.dispatch(transition);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(receiver.requests).toHaveLength(0);
    expect(deliveries.list()).toHaveLength(0);

    webhooks.update({ url: `${receiver.url}/first?token=secret` });
    service.dispatch(transition);
    await receiver.waitForCount(1);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(1));

    webhooks.update({ url: `${receiver.url}/second` });
    service.dispatch({ ...transition, event: 'up' });
    await receiver.waitForCount(2);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(2));

    expect(receiver.requests[0]).toMatchObject({
      path: '/first?token=secret',
      method: 'POST',
      contentType: 'application/json',
    });
    expect(receiver.requests[0]?.body).toMatchObject({
      event: 'down',
      consecutiveFailures: 3,
    });
    expect(receiver.requests[1]).toMatchObject({
      path: '/second',
      method: 'POST',
    });
    expect(receiver.requests[1]?.body).toMatchObject({ event: 'up' });

    const [latest] = deliveries.list();
    expect(latest).toMatchObject({
      event: 'up',
      outcome: 'delivered',
      httpStatus: 204,
      error: null,
      monitor: { id: 7, name: 'Website', url: 'https://example.com' },
    });
    expect(deliveries.get(latest!.id).payload).toMatchObject({
      event: 'up',
      url: 'https://perch.example.com/monitors/7',
    });
  });

  it('skips requests and records nothing while disabled with a saved URL', async () => {
    const receiver = await startReceiver();
    receivers.push(receiver);
    webhooks.update({ url: `${receiver.url}/hook` });
    webhooks.update({ enabled: false });

    service.dispatch(transition);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(receiver.requests).toHaveLength(0);
    expect(deliveries.list()).toHaveLength(0);
    expect(webhooks.getUrl()).toBe(`${receiver.url}/hook`);

    webhooks.update({ enabled: true });
    service.dispatch(transition);
    await receiver.waitForCount(1);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(1));
  });

  it('records failed HTTP responses without exposing the webhook URL', async () => {
    const receiver = await startReceiver(500);
    receivers.push(receiver);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    webhooks.update({ url: `${receiver.url}/hook?token=secret` });

    service.dispatch(transition);
    await receiver.waitForCount(1);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(1));

    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).toContain('HTTP 500');
    expect(message).toContain('monitor 7');
    expect(message).not.toContain('secret');
    expect(message).not.toContain('/hook');

    expect(deliveries.list()[0]).toMatchObject({
      outcome: 'failed',
      httpStatus: 500,
      error: 'HTTP 500',
    });
  });

  it('records network failures with a short reason', async () => {
    const receiver = await startReceiver();
    const url = receiver.url;
    await receiver.close();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    webhooks.update({ url: `${url}/hook` });

    service.dispatch(transition);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(1));

    const [record] = deliveries.list();
    expect(record).toMatchObject({
      outcome: 'failed',
      httpStatus: null,
      error: 'ECONNREFUSED',
    });
    expect(record!.error!.length).toBeLessThanOrEqual(200);
  });

  it('records timeouts as a short failed delivery', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    vi.spyOn(http, 'post').mockRejectedValue(
      new HttpTimeoutError({
        method: 'POST',
        url: 'https://hooks.example.com/hook?token=secret',
        timeoutMs: 5_000,
      }),
    );
    webhooks.update({ url: 'https://hooks.example.com/hook' });

    service.dispatch(transition);
    await vi.waitFor(() => expect(deliveries.list()).toHaveLength(1));

    expect(deliveries.list()[0]).toMatchObject({
      outcome: 'failed',
      httpStatus: null,
      error: 'timed out',
    });
  });

  it('does not let delivery recording failures interrupt alert delivery', async () => {
    const receiver = await startReceiver();
    receivers.push(receiver);
    vi.spyOn(deliveries, 'record').mockImplementation(() => {
      throw new Error('database unavailable');
    });
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    webhooks.update({ url: receiver.url });

    service.dispatch(transition);
    await receiver.waitForCount(1);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());

    expect(receiver.requests).toHaveLength(1);
    expect(deliveries.list()).toHaveLength(0);
    expect(String(warn.mock.calls[0]?.[0])).toContain('Could not record');
  });
});
