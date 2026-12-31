import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NotFoundException } from '@nestjs/common';
import type { WebhookPayload } from '@perch/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { monitors, webhookDeliveries } from '../db/schema.js';
import {
  WebhookDeliveriesService,
  type RecordWebhookDeliveryInput,
} from './webhook-deliveries.service.js';
import { WebhookService } from './webhook.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-deliveries-unit-'));

const payload: WebhookPayload = {
  event: 'down',
  monitor: { id: 7, name: 'Website', url: 'https://example.com' },
  checkedAt: '2026-12-30T12:00:00.000Z',
  statusCode: 503,
  latencyMs: 420,
  error: 'HTTP 503',
  consecutiveFailures: 3,
  url: 'https://perch.example.com/monitors/7',
};

function input(
  overrides: Partial<RecordWebhookDeliveryInput> = {},
): RecordWebhookDeliveryInput {
  return {
    monitorId: 7,
    monitorName: 'Website',
    monitorUrl: 'https://example.com',
    event: 'down',
    outcome: 'delivered',
    httpStatus: 204,
    durationMs: 123,
    error: null,
    attemptedAt: new Date('2026-12-30T12:00:01.000Z'),
    payload,
    ...overrides,
  };
}

describe('WebhookDeliveriesService', () => {
  let db: Database;
  let webhooks: WebhookService;
  let service: WebhookDeliveriesService;

  beforeAll(() => {
    db = openDatabase(dataDir);
    webhooks = new WebhookService(db);
    service = new WebhookDeliveriesService(db, webhooks);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    db.delete(webhookDeliveries).run();
  });

  it('records and lists deliveries newest first without payload in summaries', () => {
    service.record(
      input({
        attemptedAt: new Date('2026-12-30T12:00:01.000Z'),
        outcome: 'failed',
        httpStatus: 500,
        error: 'HTTP 500',
      }),
    );
    service.record(
      input({
        event: 'up',
        attemptedAt: new Date('2026-12-30T12:05:01.000Z'),
        httpStatus: 204,
        payload: { ...payload, event: 'up' },
      }),
    );

    const list = service.list();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      event: 'up',
      outcome: 'delivered',
      httpStatus: 204,
      error: null,
      monitor: { id: 7, name: 'Website', url: 'https://example.com' },
      attemptedAt: '2026-12-30T12:05:01.000Z',
    });
    expect(list[1]).toMatchObject({
      event: 'down',
      outcome: 'failed',
      httpStatus: 500,
      error: 'HTTP 500',
    });
    expect(list[0]).not.toHaveProperty('payload');

    const detail = service.get(list[0]!.id);
    expect(detail.payload).toEqual({ ...payload, event: 'up' });
    expect(detail).not.toHaveProperty('webhookId');
  });

  it('keeps only the newest 200 deliveries', () => {
    const start = Date.parse('2026-12-01T00:00:00.000Z');
    for (let index = 0; index < 205; index += 1) {
      service.record(
        input({
          attemptedAt: new Date(start + index * 1000),
          durationMs: index,
          payload: { ...payload, consecutiveFailures: index },
        }),
      );
    }

    const list = service.list();
    expect(list).toHaveLength(200);
    expect(list[0]?.durationMs).toBe(204);
    expect(list[199]?.durationMs).toBe(5);
    expect(
      db.select().from(webhookDeliveries).all(),
    ).toHaveLength(200);
  });

  it('keeps history after the monitor is deleted', () => {
    const monitor = db
      .insert(monitors)
      .values({ name: 'Website', url: 'https://example.com' })
      .returning()
      .get();
    service.record(input({ monitorId: monitor.id }));

    db.delete(monitors).where(eq(monitors.id, monitor.id)).run();

    expect(service.list()[0]?.monitor).toEqual({
      id: monitor.id,
      name: 'Website',
      url: 'https://example.com',
    });
  });

  it('throws NotFoundException for an unknown delivery', () => {
    expect(() => service.get(999)).toThrow(NotFoundException);
  });
});
