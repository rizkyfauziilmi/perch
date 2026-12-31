import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { HttpClient } from '@nestjs/http-client';
import { eq } from 'drizzle-orm';
import { AlertService } from '../alerts/alert.service.js';
import type { Database } from '../db/database.js';
import { checks, monitors } from '../db/schema.js';
import { CHECK_CONCURRENCY } from './constants.js';
import { performCheck, type CheckResult } from './perform-check.js';
import { nextMonitorState } from './state.js';

export interface TickSummary {
  checked: number;
  succeeded: number;
  failed: number;
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex]!;
        nextIndex += 1;
        await worker(item);
      }
    },
  );
  await Promise.all(workers);
}

@Injectable()
export class CheckerService {
  private readonly logger = new Logger(CheckerService.name);
  private tickRunning = false;

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly http: HttpClient,
    private readonly alerts: AlertService,
  ) {}

  async runTick(): Promise<TickSummary | null> {
    if (this.tickRunning) {
      return null;
    }
    this.tickRunning = true;

    try {
      const enabled = this.db
        .select()
        .from(monitors)
        .where(eq(monitors.enabled, true))
        .all();
      const summary: TickSummary = {
        checked: enabled.length,
        succeeded: 0,
        failed: 0,
      };

      await runWithConcurrency(enabled, CHECK_CONCURRENCY, async (monitor) => {
        try {
          const result = await performCheck(this.http, monitor.url);
          this.recordResult(monitor.id, result);
          if (result.ok) {
            summary.succeeded += 1;
          } else {
            summary.failed += 1;
          }
        } catch (error) {
          this.logger.error(
            `Check failed for monitor ${monitor.id}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      });

      return summary;
    } finally {
      this.tickRunning = false;
    }
  }

  private recordResult(monitorId: number, result: CheckResult): void {
    const checkedAt = new Date();
    const outcome = this.db.transaction((tx) => {
      const current = tx
        .select()
        .from(monitors)
        .where(eq(monitors.id, monitorId))
        .get();
      if (!current) {
        return null;
      }

      const { state, transition } = nextMonitorState(
        current,
        result,
        checkedAt,
      );
      tx.insert(checks)
        .values({
          monitorId,
          ok: result.ok,
          statusCode: result.statusCode,
          latencyMs: result.latencyMs,
          error: result.error,
          checkedAt,
        })
        .run();
      tx.update(monitors)
        .set({
          status: state.status,
          consecutiveFailures: state.consecutiveFailures,
          lastCheckedAt: checkedAt,
          downSince: state.downSince,
        })
        .where(eq(monitors.id, monitorId))
        .run();

      return {
        name: current.name,
        url: current.url,
        transition,
        checkedAt,
        consecutiveFailures: state.consecutiveFailures,
      };
    });

    if (!outcome || outcome.transition === 'none') {
      return;
    }

    if (outcome.transition === 'down') {
      this.logger.warn(
        `Monitor down: ${monitorId} (${outcome.name}) after ${outcome.consecutiveFailures} consecutive failures`,
      );
    } else {
      this.logger.log(`Monitor recovered: ${monitorId} (${outcome.name})`);
    }

    this.alerts.dispatch({
      event: outcome.transition,
      monitor: { id: monitorId, name: outcome.name, url: outcome.url },
      checkedAt: outcome.checkedAt,
      statusCode: result.statusCode,
      latencyMs: result.latencyMs,
      error: result.error,
      consecutiveFailures: outcome.consecutiveFailures,
    });
  }
}
