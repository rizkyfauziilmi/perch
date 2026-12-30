import { describe, expect, it } from 'vitest';
import { loginSchema } from './auth.schemas.js';

describe('loginSchema', () => {
  it('normalizes the email', () => {
    expect(
      loginSchema.parse({ email: ' Admin@Example.com ', password: 'secret' }),
    ).toEqual({ email: 'admin@example.com', password: 'secret' });
  });

  it.each([
    ['empty object', {}],
    ['missing password', { email: 'admin@example.com' }],
    ['missing email', { password: 'secret' }],
    ['invalid email', { email: 'not-an-email', password: 'secret' }],
    ['non-string email', { email: 123, password: 'secret' }],
    ['non-string password', { email: 'admin@example.com', password: 123 }],
    ['empty password', { email: 'admin@example.com', password: '' }],
    ['extra field', { email: 'admin@example.com', password: 'secret', role: 'admin' }],
  ])('rejects %s', (_name, payload) => {
    expect(loginSchema.safeParse(payload).success).toBe(false);
  });
});
