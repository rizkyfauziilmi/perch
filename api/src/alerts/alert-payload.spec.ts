import { describe, expect, it } from 'vitest';
import { buildAlertPayload, type AlertTransition } from './alert-payload.js';

const transition: AlertTransition = {
  event: 'down',
  monitor: { id: 7, name: 'Website', url: 'https://example.com' },
  checkedAt: new Date('2026-12-30T12:00:00.000Z'),
  statusCode: 503,
  latencyMs: 420,
  error: 'HTTP 503',
  consecutiveFailures: 3,
};

describe('buildAlertPayload', () => {
  it('builds the documented down payload with a monitor link', () => {
    expect(buildAlertPayload(transition, 'https://perch.example.com')).toEqual({
      event: 'down',
      monitor: { id: 7, name: 'Website', url: 'https://example.com' },
      checkedAt: '2026-12-30T12:00:00.000Z',
      statusCode: 503,
      latencyMs: 420,
      error: 'HTTP 503',
      consecutiveFailures: 3,
      url: 'https://perch.example.com/monitors/7',
    });
  });

  it('uses the successful check details for recovery', () => {
    expect(
      buildAlertPayload(
        {
          ...transition,
          event: 'up',
          statusCode: 200,
          latencyMs: 85,
          error: null,
          consecutiveFailures: 0,
        },
        'https://perch.example.com/app',
      ),
    ).toMatchObject({
      event: 'up',
      statusCode: 200,
      latencyMs: 85,
      error: null,
      consecutiveFailures: 0,
      url: 'https://perch.example.com/monitors/7',
    });
  });
});
