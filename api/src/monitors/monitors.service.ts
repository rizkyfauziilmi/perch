import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  Check as CheckResponse,
  Monitor as MonitorResponse,
  MonitorDetail,
  MonitorInput,
  MonitorUpdateInput,
} from '@perch/shared';
import { MONITOR_RECENT_CHECKS_LIMIT } from '@perch/shared';
import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { checks, monitors, type Monitor as MonitorRow } from '../db/schema.js';
import { computeUptime, DAY_MS, WEEK_MS } from './uptime.js';

interface MonitorStats {
  lastLatencyMs: number | null;
  uptime24h: number | null;
  uptime7d: number | null;
}

function toMonitorResponse(
  row: MonitorRow,
  stats: MonitorStats,
): MonitorResponse {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    enabled: row.enabled,
    status: row.status,
    consecutiveFailures: row.consecutiveFailures,
    lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
    downSince: row.downSince?.toISOString() ?? null,
    lastLatencyMs: stats.lastLatencyMs,
    uptime24h: stats.uptime24h,
    uptime7d: stats.uptime7d,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCheckResponse(row: typeof checks.$inferSelect): CheckResponse {
  return {
    id: row.id,
    ok: row.ok,
    statusCode: row.statusCode,
    latencyMs: row.latencyMs,
    error: row.error,
    checkedAt: row.checkedAt.toISOString(),
  };
}

@Injectable()
export class MonitorsService {
  private readonly logger = new Logger(MonitorsService.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  list(): MonitorResponse[] {
    const rows = this.db
      .select()
      .from(monitors)
      .orderBy(desc(monitors.createdAt), desc(monitors.id))
      .all();
    const stats = this.loadStats(rows.map((row) => row.id));
    return rows.map((row) =>
      toMonitorResponse(row, stats.get(row.id) ?? emptyStats()),
    );
  }

  get(id: number): MonitorDetail {
    const row = this.findRow(id);
    const stats = this.loadStats([id]).get(id) ?? emptyStats();
    const recentChecks = this.db
      .select()
      .from(checks)
      .where(eq(checks.monitorId, id))
      .orderBy(desc(checks.checkedAt), desc(checks.id))
      .limit(MONITOR_RECENT_CHECKS_LIMIT)
      .all();

    return {
      ...toMonitorResponse(row, stats),
      checks: recentChecks.map(toCheckResponse),
    };
  }

  create(input: MonitorInput): MonitorResponse {
    const [row] = this.db.insert(monitors).values(input).returning().all();
    this.logger.log(`Monitor created: ${row!.id} (${row!.name})`);
    return toMonitorResponse(row!, emptyStats());
  }

  update(id: number, input: MonitorUpdateInput): MonitorResponse {
    const [row] = this.db
      .update(monitors)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(monitors.id, id))
      .returning()
      .all();
    if (!row) {
      throw new NotFoundException('Monitor not found');
    }
    const stats = this.loadStats([id]).get(id) ?? emptyStats();
    this.logger.log(`Monitor updated: ${row.id} (${row.name})`);
    return toMonitorResponse(row, stats);
  }

  remove(id: number): void {
    const deleted = this.db
      .delete(monitors)
      .where(eq(monitors.id, id))
      .returning({ id: monitors.id, name: monitors.name })
      .all();
    if (deleted.length === 0) {
      throw new NotFoundException('Monitor not found');
    }
    this.logger.log(`Monitor deleted: ${deleted[0]!.id} (${deleted[0]!.name})`);
  }

  private findRow(id: number): MonitorRow {
    const row = this.db
      .select()
      .from(monitors)
      .where(eq(monitors.id, id))
      .get();
    if (!row) {
      throw new NotFoundException('Monitor not found');
    }
    return row;
  }

  private loadStats(monitorIds: number[]): Map<number, MonitorStats> {
    const stats = new Map<number, MonitorStats>();
    for (const id of monitorIds) {
      stats.set(id, emptyStats());
    }
    if (monitorIds.length === 0) {
      return stats;
    }

    const rankedChecks = this.db
      .select({
        monitorId: checks.monitorId,
        latencyMs: checks.latencyMs,
        rank: sql<number>`row_number() over (partition by ${checks.monitorId} order by ${checks.checkedAt} desc, ${checks.id} desc)`.as(
          'rank',
        ),
      })
      .from(checks)
      .where(inArray(checks.monitorId, monitorIds))
      .as('ranked_checks');

    const latestChecks = this.db
      .select({
        monitorId: rankedChecks.monitorId,
        latencyMs: rankedChecks.latencyMs,
      })
      .from(rankedChecks)
      .where(eq(rankedChecks.rank, 1))
      .all();
    for (const latest of latestChecks) {
      const entry = stats.get(latest.monitorId);
      if (entry) {
        entry.lastLatencyMs = latest.latencyMs;
      }
    }

    const now = Date.now();
    const uptime24h = this.loadUptime(monitorIds, new Date(now - DAY_MS));
    const uptime7d = this.loadUptime(monitorIds, new Date(now - WEEK_MS));
    for (const [id, entry] of stats) {
      entry.uptime24h = uptime24h.get(id) ?? null;
      entry.uptime7d = uptime7d.get(id) ?? null;
    }

    return stats;
  }

  private loadUptime(
    monitorIds: number[],
    since: Date,
  ): Map<number, number | null> {
    const rows = this.db
      .select({
        monitorId: checks.monitorId,
        okCount: sql<number>`sum(case when ${checks.ok} = 1 then 1 else 0 end)`,
        total: count(),
      })
      .from(checks)
      .where(
        and(
          inArray(checks.monitorId, monitorIds),
          gte(checks.checkedAt, since),
        ),
      )
      .groupBy(checks.monitorId)
      .all();

    const uptimes = new Map<number, number | null>();
    for (const row of rows) {
      uptimes.set(row.monitorId, computeUptime(Number(row.okCount), row.total));
    }
    return uptimes;
  }
}

function emptyStats(): MonitorStats {
  return { lastLatencyMs: null, uptime24h: null, uptime7d: null };
}
