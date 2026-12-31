import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpClient } from '@nestjs/http-client';
import type { AlertService } from '../alerts/alert.service.js';
import { openDatabase, type Database } from '../db/database.js';
import { checks, monitors } from '../db/schema.js';
import { MonitorsService } from '../monitors/monitors.service.js';
import { CheckerService } from './checker.service.js';

const dataDir = mkdtempSync(join(tmpdir(), 'perch-checker-unit-'));

interface TestServer {
  url: string;
  setStatus: (status: number) => void;
  close: () => Promise<void>;
}

const openServers: TestServer[] = [];

async function startServer(
  status = 200,
  delayMs = 0,
): Promise<TestServer> {
  let currentStatus = status;
  const server = createServer((_req, res) => {
    const respond = () => {
      res.writeHead(currentStatus);
      res.end();
    };
    if (delayMs > 0) {
      setTimeout(respond, delayMs);
    } else {
      respond();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Expected TCP address');
  }
  const testServer: TestServer = {
    url: `http://127.0.0.1:${address.port}`,
    setStatus: (next) => {
      currentStatus = next;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  openServers.push(testServer);
  return testServer;
}

afterEach(async () => {
  await Promise.all(openServers.splice(0).map((server) => server.close()));
});

describe('CheckerService', () => {
  let db: Database;
  let service: CheckerService;
  let monitorsService: MonitorsService;
  let dispatch: ReturnType<typeof vi.fn>;

  function createChecker(): CheckerService {
    return new CheckerService(
      db,
      new HttpClient({
        retry: false,
        throwOnHttpError: false,
        redirect: 'follow',
      }),
      { dispatch } as unknown as AlertService,
    );
  }

  beforeAll(() => {
    db = openDatabase(dataDir);
  });

  afterAll(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    db.delete(checks).run();
    db.delete(monitors).run();
    dispatch = vi.fn();
    service = createChecker();
    monitorsService = new MonitorsService(db);
  });

  function createMonitor(url: string, enabled = true) {
    return monitorsService.create({ name: 'Website', url, enabled });
  }

  it('stores a check and updates the monitor state', async () => {
    const server = await startServer();
    const monitor = createMonitor(server.url);
    const disabled = createMonitor(server.url, false);

    const summary = await service.runTick();
    expect(summary).toEqual({ checked: 1, succeeded: 1, failed: 0 });

    const detail = monitorsService.get(monitor.id);
    expect(detail.status).toBe('up');
    expect(detail.consecutiveFailures).toBe(0);
    expect(detail.lastCheckedAt).not.toBeNull();
    expect(detail.downSince).toBeNull();
    expect(detail.lastLatencyMs).toBeGreaterThanOrEqual(0);
    expect(detail.uptime24h).toBe(100);
    expect(detail.checks).toHaveLength(1);
    expect(detail.checks[0]).toMatchObject({
      ok: true,
      statusCode: 200,
      error: null,
    });
    expect(monitorsService.get(disabled.id).checks).toEqual([]);

    await service.runTick();
    expect(monitorsService.get(monitor.id).checks).toHaveLength(2);
  });

  it('tracks failures, enters down once, and recovers', async () => {
    const server = await startServer(503);
    const monitor = createMonitor(server.url);

    await service.runTick();
    let detail = monitorsService.get(monitor.id);
    expect(detail).toMatchObject({
      status: 'pending',
      consecutiveFailures: 1,
      downSince: null,
    });
    expect(detail.checks[0]).toMatchObject({
      ok: false,
      statusCode: 503,
      error: 'HTTP 503',
    });

    await service.runTick();
    detail = monitorsService.get(monitor.id);
    expect(detail).toMatchObject({
      status: 'pending',
      consecutiveFailures: 2,
      downSince: null,
    });

    await service.runTick();
    detail = monitorsService.get(monitor.id);
    expect(detail.status).toBe('down');
    expect(detail.consecutiveFailures).toBe(3);
    const downSince = detail.downSince;
    expect(downSince).not.toBeNull();

    await service.runTick();
    detail = monitorsService.get(monitor.id);
    expect(detail.status).toBe('down');
    expect(detail.consecutiveFailures).toBe(4);
    expect(detail.downSince).toBe(downSince);
    expect(detail.uptime24h).toBe(0);

    server.setStatus(200);
    await service.runTick();
    detail = monitorsService.get(monitor.id);
    expect(detail.status).toBe('up');
    expect(detail.consecutiveFailures).toBe(0);
    expect(detail.downSince).toBeNull();
    expect(detail.checks).toHaveLength(5);
    expect(detail.checks[0]?.ok).toBe(true);
  });

  it('dispatches one alert per transition and does not repeat after restart', async () => {
    const server = await startServer(503);
    const monitor = createMonitor(server.url);

    await service.runTick();
    await service.runTick();
    await service.runTick();
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      event: 'down',
      monitor: { id: monitor.id, name: 'Website', url: server.url },
      statusCode: 503,
      error: 'HTTP 503',
      consecutiveFailures: 3,
    });
    expect(dispatch.mock.calls[0]?.[0].checkedAt).toBeInstanceOf(Date);

    service = createChecker();
    await service.runTick();
    expect(dispatch).toHaveBeenCalledTimes(1);

    server.setStatus(200);
    await service.runTick();
    await service.runTick();
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch.mock.calls[1]?.[0]).toMatchObject({
      event: 'up',
      monitor: { id: monitor.id, name: 'Website', url: server.url },
      statusCode: 200,
      error: null,
      consecutiveFailures: 0,
    });
  });

  it('skips a tick that overlaps a running tick', async () => {
    const server = await startServer(200, 80);
    createMonitor(server.url);

    const first = service.runTick();
    const second = await service.runTick();
    expect(second).toBeNull();

    const summary = await first;
    expect(summary).toEqual({ checked: 1, succeeded: 1, failed: 0 });
  });
});
