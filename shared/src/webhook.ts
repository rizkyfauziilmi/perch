import { z } from 'zod';

export const WEBHOOK_URL_MAX_LENGTH = 2048;
export const WEBHOOK_DELIVERY_LIMIT = 200;
export const WEBHOOK_ERROR_MAX_LENGTH = 200;

const webhookUrlSchema = z
  .string()
  .trim()
  .max(
    WEBHOOK_URL_MAX_LENGTH,
    `Webhook URL must be at most ${WEBHOOK_URL_MAX_LENGTH} characters`,
  )
  .nullable()
  .transform((value) => (value === '' ? null : value))
  .pipe(
    z
      .url({
        protocol: /^https?$/,
        error: 'Enter a valid http(s) URL',
      })
      .nullable(),
  );

export const webhookUpdateSchema = z
  .strictObject({
    url: webhookUrlSchema.optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => value.url !== undefined || value.enabled !== undefined, {
    message: 'Provide a webhook URL or enabled state',
  });

export type WebhookUpdateInput = z.output<typeof webhookUpdateSchema>;

export const webhookSchema = z.object({
  url: z.string().nullable(),
  enabled: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Webhook = z.output<typeof webhookSchema>;

export const webhookEventSchema = z.enum(['down', 'up']);
export type WebhookEvent = z.output<typeof webhookEventSchema>;

export const webhookDeliveryOutcomeSchema = z.enum(['delivered', 'failed']);
export type WebhookDeliveryOutcome = z.output<
  typeof webhookDeliveryOutcomeSchema
>;

export const webhookPayloadSchema = z.object({
  event: webhookEventSchema,
  monitor: z.object({
    id: z.number().int(),
    name: z.string(),
    url: z.string(),
  }),
  checkedAt: z.iso.datetime(),
  statusCode: z.number().int().nullable(),
  latencyMs: z.number().int().nonnegative().nullable(),
  error: z.string().nullable(),
  consecutiveFailures: z.number().int().nonnegative(),
  url: z.string(),
});

export type WebhookPayload = z.output<typeof webhookPayloadSchema>;

export const webhookDeliverySummarySchema = z.object({
  id: z.number().int(),
  event: webhookEventSchema,
  monitor: z.object({
    id: z.number().int(),
    name: z.string(),
    url: z.string(),
  }),
  outcome: webhookDeliveryOutcomeSchema,
  httpStatus: z.number().int().nullable(),
  durationMs: z.number().int().nonnegative(),
  error: z.string().nullable(),
  attemptedAt: z.iso.datetime(),
});

export type WebhookDeliverySummary = z.output<
  typeof webhookDeliverySummarySchema
>;

export const webhookDeliverySchema = webhookDeliverySummarySchema.extend({
  payload: webhookPayloadSchema,
});

export type WebhookDelivery = z.output<typeof webhookDeliverySchema>;
