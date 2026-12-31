import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../db/database.js';
import { webhooks } from '../db/schema.js';
import { WebhookService } from './webhook.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-webhook-unit-'));
const WEBHOOK_URL = 'https://hooks.example.com/perch?token=secret';

describe('WebhookService', () => {
  let db: Database;
  let service: WebhookService;

  beforeAll(() => {
    db = openDatabase(dataDir);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    service = new WebhookService(db);
    service.update({ url: null });
  });

  it('starts with webhooks disabled', () => {
    expect(service.get()).toMatchObject({ url: null, enabled: false });
    expect(service.get().createdAt).toEqual(expect.any(String));
    expect(service.get().updatedAt).toEqual(expect.any(String));
    expect(service.getUrl()).toBeNull();
    expect(service.getActiveUrl()).toBeNull();
  });

  it('creates the singleton row on demand for databases created without migrations', () => {
    db.delete(webhooks).run();

    expect(service.get()).toMatchObject({ url: null, enabled: false });
    expect(db.select().from(webhooks).all()).toHaveLength(1);
  });

  it('auto-enables a first URL and clears both URL and enabled state', () => {
    expect(service.update({ url: WEBHOOK_URL })).toMatchObject({
      url: WEBHOOK_URL,
      enabled: true,
    });
    expect(service.get()).toMatchObject({ url: WEBHOOK_URL, enabled: true });
    expect(service.getActiveUrl()).toBe(WEBHOOK_URL);

    expect(service.update({ url: null })).toMatchObject({
      url: null,
      enabled: false,
    });
    expect(service.getUrl()).toBeNull();
    expect(service.getActiveUrl()).toBeNull();
  });

  it('disables and re-enables without deleting the saved URL', () => {
    service.update({ url: WEBHOOK_URL });

    expect(service.update({ enabled: false })).toMatchObject({
      url: WEBHOOK_URL,
      enabled: false,
    });
    expect(service.getUrl()).toBe(WEBHOOK_URL);
    expect(service.getActiveUrl()).toBeNull();

    expect(service.update({ enabled: true })).toMatchObject({
      url: WEBHOOK_URL,
      enabled: true,
    });
    expect(service.getActiveUrl()).toBe(WEBHOOK_URL);
  });

  it('rejects enabling without a saved URL', () => {
    expect(() => service.update({ enabled: true })).toThrow(
      BadRequestException,
    );
    expect(() => service.update({ url: null, enabled: true })).toThrow(
      BadRequestException,
    );
  });

  it('keeps an explicitly disabled URL disabled when the URL is changed', () => {
    service.update({ url: WEBHOOK_URL });
    service.update({ enabled: false });

    expect(
      service.update({ url: 'https://hooks.example.com/other' }),
    ).toMatchObject({
      url: 'https://hooks.example.com/other',
      enabled: false,
    });
  });
});
