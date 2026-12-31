import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const monitors = sqliteTable(
  'monitors',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    url: text('url').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    status: text('status', { enum: ['pending', 'up', 'down'] })
      .notNull()
      .default('pending'),
    consecutiveFailures: integer('consecutive_failures').notNull().default(0),
    lastCheckedAt: integer('last_checked_at', { mode: 'timestamp_ms' }),
    downSince: integer('down_since', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    check(
      'monitors_status_check',
      sql`${table.status} in ('pending', 'up', 'down')`,
    ),
  ],
);

export const checks = sqliteTable(
  'checks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    monitorId: integer('monitor_id')
      .notNull()
      .references(() => monitors.id, { onDelete: 'cascade' }),
    ok: integer('ok', { mode: 'boolean' }).notNull(),
    statusCode: integer('status_code'),
    latencyMs: integer('latency_ms'),
    error: text('error'),
    checkedAt: integer('checked_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('checks_monitor_id_checked_at_idx').on(
      table.monitorId,
      table.checkedAt,
    ),
  ],
);

export const webhooks = sqliteTable(
  'webhooks',
  {
    id: integer('id').primaryKey(),
    url: text('url'),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [check('webhooks_singleton_check', sql`${table.id} = 1`)],
);

export const webhookDeliveries = sqliteTable(
  'webhook_deliveries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    webhookId: integer('webhook_id')
      .notNull()
      .references(() => webhooks.id, { onDelete: 'cascade' }),
    monitorId: integer('monitor_id').notNull(),
    monitorName: text('monitor_name').notNull(),
    monitorUrl: text('monitor_url').notNull(),
    event: text('event', { enum: ['down', 'up'] }).notNull(),
    outcome: text('outcome', { enum: ['delivered', 'failed'] }).notNull(),
    httpStatus: integer('http_status'),
    durationMs: integer('duration_ms').notNull(),
    error: text('error'),
    attemptedAt: integer('attempted_at', { mode: 'timestamp_ms' }).notNull(),
    payload: text('payload').notNull(),
  },
  (table) => [
    index('webhook_deliveries_webhook_id_attempted_at_idx').on(
      table.webhookId,
      table.attemptedAt,
    ),
    check(
      'webhook_deliveries_event_check',
      sql`${table.event} in ('down', 'up')`,
    ),
    check(
      'webhook_deliveries_outcome_check',
      sql`${table.outcome} in ('delivered', 'failed')`,
    ),
  ],
);

export type Monitor = typeof monitors.$inferSelect;
export type NewMonitor = typeof monitors.$inferInsert;
export type Check = typeof checks.$inferSelect;
export type NewCheck = typeof checks.$inferInsert;
export type WebhookRow = typeof webhooks.$inferSelect;
export type NewWebhookRow = typeof webhooks.$inferInsert;
export type WebhookDeliveryRow = typeof webhookDeliveries.$inferSelect;
export type NewWebhookDeliveryRow = typeof webhookDeliveries.$inferInsert;
