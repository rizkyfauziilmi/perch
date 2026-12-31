import { createServer, type RequestListener } from 'node:http';
import { HttpClient } from '@nestjs/http-client';
import { afterEach, describe, expect, it } from 'vitest';
import { performCheck } from './perform-check.js';

const servers: Array<() => Promise<void>> = [];
const client = new HttpClient({
  retry: false,
  throwOnHttpError: false,
  redirect: 'follow',
});

afterEach(async () => {
  await Promise.all(servers.splice(0).map((close) => close()));
});

async function startServer(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Expected TCP address');
  }
  servers.push(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  );
  return `http://127.0.0.1:${address.port}`;
}

describe('performCheck', () => {
  it('treats 2xx responses as ok and measures latency', async () => {
    const url = await startServer((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });

    const result = await performCheck(client, url);
    expect(result.ok).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBeNull();
  });

  it('treats non-2xx responses as failures with the status code', async () => {
    const url = await startServer((_req, res) => {
      res.writeHead(503);
      res.end();
    });

    const result = await performCheck(client, url);
    expect(result.ok).toBe(false);
    expect(result.statusCode).toBe(503);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBe('HTTP 503');
  });

  it('follows redirects and uses the final status', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/ok') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(302, { Location: '/ok' });
      res.end();
    });

    const result = await performCheck(client, url);
    expect(result.ok).toBe(true);
    expect(result.statusCode).toBe(204);
  });

  it('reports timeouts without status or latency', async () => {
    const url = await startServer((_req, _res) => {
      // Never responds.
    });

    const result = await performCheck(client, url, { timeoutMs: 50 });
    expect(result).toEqual({
      ok: false,
      statusCode: null,
      latencyMs: null,
      error: 'Timeout',
    });
  });

  it('reports network errors', async () => {
    const url = await startServer((_req, res) => {
      res.writeHead(200);
      res.end();
    });
    await servers.pop()!();

    const result = await performCheck(client, url, { timeoutMs: 1000 });
    expect(result.ok).toBe(false);
    expect(result.statusCode).toBeNull();
    expect(result.latencyMs).toBeNull();
    expect(result.error).toBeTruthy();
  });

  it('truncates error messages to 200 characters', async () => {
    const failingClient = {
      get: async () => {
        throw new Error('x'.repeat(500));
      },
    } as unknown as HttpClient;

    const result = await performCheck(failingClient, 'https://example.com');
    expect(result.error).toHaveLength(200);
  });

  it('uses the injected clock for latency', async () => {
    const times = [1000, 1042];
    const fakeClient = {
      get: async () => ({
        ok: true,
        status: 200,
        data: new Response(null, { status: 200 }),
      }),
    } as unknown as HttpClient;

    const result = await performCheck(fakeClient, 'https://example.com', {
      now: () => times.shift() ?? 0,
    });
    expect(result.ok).toBe(true);
    expect(result.latencyMs).toBe(42);
  });
});
