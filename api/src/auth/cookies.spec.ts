import { describe, expect, it } from 'vitest';
import { readCookie } from './cookies.js';

describe('readCookie', () => {
  it('returns the decoded cookie value', () => {
    expect(readCookie('theme=dark; perch_session=a%2Eb; other=1', 'perch_session')).toBe('a.b');
  });

  it('returns undefined when the cookie or header is missing', () => {
    expect(readCookie(undefined, 'perch_session')).toBeUndefined();
    expect(readCookie('other=1', 'perch_session')).toBeUndefined();
  });

  it('returns undefined for malformed encoding', () => {
    expect(readCookie('perch_session=%E0%A4%A', 'perch_session')).toBeUndefined();
  });
});
