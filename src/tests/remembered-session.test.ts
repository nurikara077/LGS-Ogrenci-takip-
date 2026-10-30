import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {clearSession, issueSession, sessionUserId} from '../../api/_lib/session';

describe('remembered login sessions', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SESSION_SECRET', 'remember-session-test-secret');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-30T09:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  function createCookie(rememberMe = false) {
    let cookie = '';
    issueSession({setHeader: (_name, value) => { cookie = value; }}, {id: 'student-1'}, rememberMe);
    return cookie;
  }
  const user = (cookie: string) => sessionUserId({headers: {cookie: cookie.split(';')[0]}});

  it('keeps ordinary sessions at eight hours', () => {
    const cookie = createCookie();
    expect(cookie).toContain('Max-Age=28800');
    expect(user(cookie)).toBe('student-1');
    vi.advanceTimersByTime(8 * 60 * 60 * 1000);
    expect(user(cookie)).toBeUndefined();
  });

  it('remembers a student across days and expires after thirty days', () => {
    const cookie = createCookie(true);
    expect(cookie).toContain('Max-Age=2592000');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    vi.advanceTimersByTime(29 * 24 * 60 * 60 * 1000);
    expect(user(cookie)).toBe('student-1');
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(user(cookie)).toBeUndefined();
  });

  it('rejects a modified remembered cookie and clears it on logout', () => {
    const cookie = createCookie(true);
    const [nameAndPayload, signature] = cookie.split(';')[0].split('.');
    const altered = nameAndPayload.replace(/=.+$/, '=' + Buffer.from(JSON.stringify({id: 'other-student', exp: 9999999999})).toString('base64url'));
    expect(user(`${altered}.${signature}`)).toBeUndefined();
    let cleared = '';
    clearSession({setHeader: (_name, value) => { cleared = value; }});
    expect(cleared).toContain('Max-Age=0');
    expect(user(cleared)).toBeUndefined();
  });
});
