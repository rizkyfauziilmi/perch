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

  it('uses required messages and does not reveal length limits', () => {
    const result = loginSchema.safeParse({ email: '', password: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toEqual(['Email is required', 'Password is required']);
      expect(messages.join(' ')).not.toMatch(/characters|minimum|maximum|at least/i);
    }

    const missing = loginSchema.safeParse({});
    expect(missing.success).toBe(false);
    if (!missing.success) {
      expect(missing.error.issues.map((issue) => issue.message)).toEqual([
        'Email is required',
        'Password is required',
      ]);
    }

    const tooLong = loginSchema.safeParse({
      email: 'admin@example.com',
      password: 'x'.repeat(1025),
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues[0]?.message).toBe('Invalid password');
    }
  });
});
