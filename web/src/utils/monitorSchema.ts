import { z } from 'zod'

export const monitorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  url: z
    .string()
    .trim()
    .max(2048, 'URL must be at most 2048 characters')
    .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http(s) URL' })),
  enabled: z.boolean(),
})

export type MonitorFormData = z.output<typeof monitorSchema>
