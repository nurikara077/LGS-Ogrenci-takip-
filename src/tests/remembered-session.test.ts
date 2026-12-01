import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {clearSession, issueSession, sessionUserId} from '../../api/_lib/session';

describe('remembered login sessions', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SESSION_SECRET', 'remember-session-test-secret');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-30T09:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  async function createCookie(rememberMe = false) {
    let cookie = '';
    await issueSession({setHeader: (_name, value) => { cookie = value; }}, {id: 'student-1'}, rememberMe);
    return cookie;
  }
  const user = (cookie: string) => sessionUserId({headers: {cookie: cookie.split(';')[0]}});

  it('keeps ordinary sessions in a browser-session cookie with an eight-hour server expiry', async () => {
    const cookie = await createCookie();
    expect(cookie).not.toContain('Max-Age=');
    await expect(user(cookie)).resolves.toBe('student-1');
    vi.advanceTimersByTime(8 * 60 * 60 * 1000);
    await expect(user(cookie)).resolves.toBeUndefined();
  });

  it('remembers a student across days and expires after thirty days', async () => {
    const cookie = await createCookie(true);
    expect(cookie).toContain('Max-Age=2592000');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    vi.advanceTimersByTime(29 * 24 * 60 * 60 * 1000);
    await expect(user(cookie)).resolves.toBe('student-1');
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    await expect(user(cookie)).resolves.toBeUndefined();
  });

  it('rejects a modified remembered cookie and revokes it on logout', async () => {
    const cookie = await createCookie(true);
    const [nameAndPayload, signature] = cookie.split(';')[0].split('.');
    const altered = nameAndPayload.replace(/=.+$/, '=' + Buffer.from(JSON.stringify({id: 'other-student', exp: 9999999999})).toString('base64url'));
    await expect(user(`${altered}.${signature}`)).resolves.toBeUndefined();
    let cleared = '';
    await clearSession({headers: {cookie}}, {setHeader: (_name, value) => { cleared = value; }});
    expect(cleared).toContain('Max-Age=0');
    await expect(user(cookie)).resolves.toBeUndefined();
    await expect(user(cleared)).resolves.toBeUndefined();
  });
});
