import { z } from 'zod';

export const MONITOR_NAME_MAX_LENGTH = 100;
export const MONITOR_URL_MAX_LENGTH = 2048;
export const MONITOR_RECENT_CHECKS_LIMIT = 100;

const monitorNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(
    MONITOR_NAME_MAX_LENGTH,
    `Name must be at most ${MONITOR_NAME_MAX_LENGTH} characters`,
  );

const monitorUrlSchema = z
  .string()
  .trim()
  .max(
    MONITOR_URL_MAX_LENGTH,
    `URL must be at most ${MONITOR_URL_MAX_LENGTH} characters`,
  )
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http(s) URL' }));

export const monitorStatusSchema = z.enum(['pending', 'up', 'down']);

export type MonitorStatus = z.output<typeof monitorStatusSchema>;

export const monitorInputSchema = z.strictObject({
  name: monitorNameSchema,
  url: monitorUrlSchema,
  enabled: z.boolean(),
});

export type MonitorInput = z.output<typeof monitorInputSchema>;

export const monitorUpdateSchema = z
  .strictObject({
    name: monitorNameSchema.optional(),
    url: monitorUrlSchema.optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: 'At least one field is required',
  });

export type MonitorUpdateInput = z.output<typeof monitorUpdateSchema>;

export const checkSchema = z.object({
  id: z.number().int(),
  ok: z.boolean(),
  statusCode: z.number().int().nullable(),
  latencyMs: z.number().int().nonnegative().nullable(),
  error: z.string().nullable(),
  checkedAt: z.iso.datetime(),
});

export type Check = z.output<typeof checkSchema>;

export const monitorSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  url: z.string(),
  enabled: z.boolean(),
  status: monitorStatusSchema,
  consecutiveFailures: z.number().int().nonnegative(),
  lastCheckedAt: z.iso.datetime().nullable(),
  downSince: z.iso.datetime().nullable(),
  lastLatencyMs: z.number().int().nonnegative().nullable(),
  uptime24h: z.number().min(0).max(100).nullable(),
  uptime7d: z.number().min(0).max(100).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Monitor = z.output<typeof monitorSchema>;

export const monitorDetailSchema = monitorSchema.extend({
  checks: z.array(checkSchema),
});

export type MonitorDetail = z.output<typeof monitorDetailSchema>;
