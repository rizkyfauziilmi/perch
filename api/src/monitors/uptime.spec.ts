import { describe, expect, it } from 'vitest';
import { computeUptime } from './uptime.js';

describe('computeUptime', () => {
  it('returns null when there are no checks', () => {
    expect(computeUptime(0, 0)).toBeNull();
  });

  it('returns 100 when all checks are ok and 0 when all fail', () => {
    expect(computeUptime(5, 5)).toBe(100);
    expect(computeUptime(0, 5)).toBe(0);
  });

  it('rounds percentages to one decimal', () => {
    expect(computeUptime(2, 3)).toBe(66.7);
    expect(computeUptime(1, 3)).toBe(33.3);
    expect(computeUptime(999, 1000)).toBe(99.9);
  });
});
