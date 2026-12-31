import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Interval } from '@nestjs/schedule';
import type { Database } from '../db/database.js';
import { CheckerService } from './checker.service.js';
import { CHECK_INTERVAL_MS, PRUNE_INTERVAL_MS } from './constants.js';
import { pruneChecks } from './retention.js';

@Injectable()
export class SchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly checker: CheckerService,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  onApplicationBootstrap(): void {
    this.logger.log(
      `Check scheduler started (every ${CHECK_INTERVAL_MS / 1000}s, prune every ${PRUNE_INTERVAL_MS / 3_600_000}h)`,
    );
    this.prune();
    void this.tick();
  }

  @Interval('check-monitors', CHECK_INTERVAL_MS)
  async tick(): Promise<void> {
    try {
      await this.checker.runTick();
    } catch (error) {
      this.logger.error(
        `Check tick failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  @Interval('prune-checks', PRUNE_INTERVAL_MS)
  prune(): void {
    try {
      const removed = pruneChecks(this.db);
      if (removed > 0) {
        this.logger.log(`Pruned ${removed} expired checks`);
      }
    } catch (error) {
      this.logger.error(
        `Check prune failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
