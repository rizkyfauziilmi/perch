import { z } from 'zod';

export const loginSchema = z.strictObject({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .min(1, { error: 'Email is required' })
    .pipe(z.email({ error: 'Enter a valid email address' })),
  password: z
    .string({ error: 'Password is required' })
    .min(1, { error: 'Password is required' })
    .max(1024, { error: 'Invalid password' }),
});

export type LoginInput = z.output<typeof loginSchema>;

export const sessionUserSchema = z.strictObject({
  email: z.email(),
});

export type SessionUser = z.output<typeof sessionUserSchema>;
