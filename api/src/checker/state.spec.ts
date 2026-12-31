import { describe, expect, it } from 'vitest';
import { nextMonitorState, type MonitorState } from './state.js';

const checkedAt = new Date('2026-12-31T12:00:00.000Z');

function state(overrides: Partial<MonitorState> = {}): MonitorState {
  return {
    status: 'pending',
    consecutiveFailures: 0,
    downSince: null,
    ...overrides,
  };
}

describe('nextMonitorState', () => {
  it('keeps pending on the first and second failures', () => {
    const first = nextMonitorState(state(), { ok: false }, checkedAt);
    expect(first).toEqual({
      state: { status: 'pending', consecutiveFailures: 1, downSince: null },
      transition: 'none',
    });

    const second = nextMonitorState(first.state, { ok: false }, checkedAt);
    expect(second).toEqual({
      state: { status: 'pending', consecutiveFailures: 2, downSince: null },
      transition: 'none',
    });
  });

  it('enters down on the third consecutive failure from pending', () => {
    const result = nextMonitorState(
      state({ consecutiveFailures: 2 }),
      { ok: false },
      checkedAt,
    );
    expect(result).toEqual({
      state: { status: 'down', consecutiveFailures: 3, downSince: checkedAt },
      transition: 'down',
    });
  });

  it('keeps up on the first and second failures', () => {
    const current = state({ status: 'up' });
    const first = nextMonitorState(current, { ok: false }, checkedAt);
    expect(first.state).toEqual({
      status: 'up',
      consecutiveFailures: 1,
      downSince: null,
    });
    expect(first.transition).toBe('none');

    const second = nextMonitorState(first.state, { ok: false }, checkedAt);
    expect(second.state).toEqual({
      status: 'up',
      consecutiveFailures: 2,
      downSince: null,
    });
    expect(second.transition).toBe('none');
  });

  it('enters down on the third failure from up', () => {
    const result = nextMonitorState(
      state({ status: 'up', consecutiveFailures: 2 }),
      { ok: false },
      checkedAt,
    );
    expect(result).toEqual({
      state: { status: 'down', consecutiveFailures: 3, downSince: checkedAt },
      transition: 'down',
    });
  });

  it('stays down without a new transition while failing', () => {
    const downSince = new Date('2026-12-30T00:00:00.000Z');
    const result = nextMonitorState(
      state({ status: 'down', consecutiveFailures: 3, downSince }),
      { ok: false },
      checkedAt,
    );
    expect(result).toEqual({
      state: { status: 'down', consecutiveFailures: 4, downSince },
      transition: 'none',
    });
  });

  it('becomes up without a transition from pending or up', () => {
    const fromPending = nextMonitorState(
      state({ consecutiveFailures: 2 }),
      { ok: true },
      checkedAt,
    );
    expect(fromPending).toEqual({
      state: { status: 'up', consecutiveFailures: 0, downSince: null },
      transition: 'none',
    });

    const fromUp = nextMonitorState(
      state({ status: 'up', consecutiveFailures: 2 }),
      { ok: true },
      checkedAt,
    );
    expect(fromUp).toEqual({
      state: { status: 'up', consecutiveFailures: 0, downSince: null },
      transition: 'none',
    });
  });

  it('recovers from down with a single up transition', () => {
    const downSince = new Date('2026-12-30T00:00:00.000Z');
    const recovered = nextMonitorState(
      state({ status: 'down', consecutiveFailures: 5, downSince }),
      { ok: true },
      checkedAt,
    );
    expect(recovered).toEqual({
      state: { status: 'up', consecutiveFailures: 0, downSince: null },
      transition: 'up',
    });

    const nextOk = nextMonitorState(recovered.state, { ok: true }, checkedAt);
    expect(nextOk.transition).toBe('none');
  });
});
