import type { MonitorStatus } from '@perch/shared';
import { FAILURE_THRESHOLD } from './constants.js';

export type StateTransition = 'none' | 'down' | 'up';

export interface MonitorState {
  status: MonitorStatus;
  consecutiveFailures: number;
  downSince: Date | null;
}

export interface StateAdvance {
  state: MonitorState;
  transition: StateTransition;
}

export function nextMonitorState(
  current: MonitorState,
  result: { ok: boolean },
  checkedAt: Date,
): StateAdvance {
  if (result.ok) {
    return {
      state: { status: 'up', consecutiveFailures: 0, downSince: null },
      transition: current.status === 'down' ? 'up' : 'none',
    };
  }

  const consecutiveFailures = current.consecutiveFailures + 1;

  if (current.status === 'down') {
    return {
      state: { ...current, consecutiveFailures },
      transition: 'none',
    };
  }

  if (consecutiveFailures >= FAILURE_THRESHOLD) {
    return {
      state: { status: 'down', consecutiveFailures, downSince: checkedAt },
      transition: 'down',
    };
  }

  return {
    state: { ...current, consecutiveFailures },
    transition: 'none',
  };
}
