import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({
  users: new Map<string, {
    id: string;
    organizationId: string;
    email: string;
    displayName: string;
    role: string;
    isActive: boolean;
  }>(),
  credentials: new Map<string, {
    userId: string;
    passwordHash: string;
    mustChangePassword: boolean;
  }>(),
  updateAuthCredentialIfUnchanged: vi.fn(),
  createAuthCredential: vi.fn(),
  listAuthCredentialHashesByUserIds: vi.fn(),
  readShadowClasses: vi.fn(),
}));

vi.mock('./_lib/supabaseAuthRepository.js', () => ({
  createAuthCredential: state.createAuthCredential,
  createAuthUserWithCredential: vi.fn(),
  findAuthCredentialByUserId: vi.fn(async (userId: string) => state.credentials.get(userId) ?? null),
  findAuthUserByEmail: vi.fn(async (email: string) =>
    Array.from(state.users.values()).find((user) => user.email === email) ?? null),
  findAuthUserById: vi.fn(async (userId: string) => state.users.get(userId) ?? null),
  listAuthCredentialHashesByUserIds: state.listAuthCredentialHashesByUserIds,
  listAuthUsersByOrganization: vi.fn(async (organizationId: string) =>
    Array.from(state.users.values()).filter((user) => user.organizationId === organizationId)),
  SupabaseAuthRepositoryError: class SupabaseAuthRepositoryError extends Error {},
  updateAuthCredentialIfUnchanged: state.updateAuthCredentialIfUnchanged,
}));

vi.mock('./_lib/supabaseStudentsRepository.js', () => ({
  createSupabaseStudent: vi.fn(),
  StudentCreationRequestError: class StudentCreationRequestError extends Error {},
}));

vi.mock('./_lib/supabaseActor.js', () => ({
  SupabaseActorAuthenticationError: class SupabaseActorAuthenticationError extends Error {},
}));

vi.mock('./_lib/supabaseClassesRepository.js', () => ({
  readShadowClasses: state.readShadowClasses,
}));

import authHandler from './auth.js';
import shadowClassesHandler from './shadow-classes.js';
import {hashPbkdf2Password, verifyPbkdf2Password} from './_lib/authCrypto.js';
import {issueSession} from './_lib/session.js';

function response() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
    setHeader(name: string, value: string) { this.headers[name] = value; },
  };
}

function cookie(userId: string, passwordHash: string): string {
  const res = response();
  issueSession(res, {id: userId}, passwordHash);
  return res.headers['Set-Cookie'].split(';')[0] ?? '';
}

async function authRequest(body: Record<string, unknown>, sessionCookie?: string) {
  const res = response();
  await authHandler({
    method: 'POST',
    body,
    headers: sessionCookie ? {cookie: sessionCookie} : undefined,
  }, res);
  return res;
}

async function protectedRequest(sessionCookie: string) {
  const res = response();
  await shadowClassesHandler({method: 'GET', headers: {cookie: sessionCookie}}, res);
  return res;
}

function user(id: string, role: string, organizationId = 'org-1') {
  return {
    id,
    organizationId,
    email: `${id}@example.test`,
    displayName: id,
    role,
    isActive: true,
  };
}

function setCredential(userId: string, password: string, mustChangePassword = false) {
  const credential = {userId, passwordHash: hashPbkdf2Password(password), mustChangePassword};
  state.credentials.set(userId, credential);
  return credential;
}

function compareAndSetCredential(
  userId: string,
  expectedHash: string,
  expectedMustChangePassword: boolean,
  updates: {passwordHash?: string; mustChangePassword?: boolean},
) {
  const current = state.credentials.get(userId);
  if (!current || current.passwordHash !== expectedHash
    || current.mustChangePassword !== expectedMustChangePassword) return null;
  const updated = {...current, ...updates};
  state.credentials.set(userId, updated);
  return updated;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.users.clear();
  state.credentials.clear();
  vi.stubEnv('AUTH_SESSION_SECRET', 'auth-session-invalidation-test-secret');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', 'admin@example.test');
  vi.stubEnv('LEGACY_SHARED_PASSWORD_TRANSITION_START_AT', new Date(Date.now() - 1000).toISOString());
  state.readShadowClasses.mockResolvedValue([]);
  state.listAuthCredentialHashesByUserIds.mockImplementation(async (userIds: string[]) =>
    userIds.flatMap((userId) => {
      const credential = state.credentials.get(userId);
      return credential ? [{userId, passwordHash: credential.passwordHash}] : [];
    }));
  state.updateAuthCredentialIfUnchanged.mockImplementation(compareAndSetCredential);
  state.createAuthCredential.mockImplementation(async (
    userId: string,
    passwordHash: string,
    mustChangePassword: boolean,
  ) => {
    if (state.credentials.has(userId)) throw new Error('unique constraint conflict');
    const credential = {userId, passwordHash, mustChangePassword};
    state.credentials.set(userId, credential);
    return credential;
  });
  state.users.set('admin-1', user('admin-1', 'ADMIN'));
  state.users.set('student-1', user('student-1', 'STUDENT'));
  setCredential('admin-1', 'admin-password');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('credential-bound authentication sessions', () => {
  it('rejects pre-cutover stateless cookies that are not bound to a credential hash', async () => {
    const credential = setCredential('student-1', 'current-password');
    const oldCookieResponse = response();
    issueSession(oldCookieResponse, {id: 'student-1'});
    const oldCookie = oldCookieResponse.headers['Set-Cookie'].split(';')[0] ?? '';

    expect((await authRequest({action: 'restore-session'}, oldCookie)).statusCode).toBe(401);
    expect((await authRequest({
      action: 'change-password',
      currentPassword: 'current-password',
      newPassword: 'selected-password',
    }, oldCookie)).statusCode).toBe(401);
    expect((await protectedRequest(oldCookie)).statusCode).toBe(401);
    expect(state.credentials.get('student-1')).toEqual(credential);
    expect(state.readShadowClasses).not.toHaveBeenCalled();
  });

  it('invalidates a reset account’s prior cookie for restore, password change, and protected APIs', async () => {
    const targetCredential = setCredential('student-1', 'old-student-password');
    const oldStudentCookie = cookie('student-1', targetCredential.passwordHash);
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const reset = await authRequest({action: 'reset-password', targetUserId: 'student-1'}, adminCookie);
    expect(reset.statusCode).toBe(200);
    expect(reset.body).toMatchObject({success: true, temporaryPassword: expect.any(String)});
    expect(reset.headers['Cache-Control']).toBe('no-store');
    expect(JSON.stringify(reset.body)).not.toMatch(/password_?hash|pbkdf2/i);
    expect(state.credentials.get('student-1')?.mustChangePassword).toBe(true);

    const restore = await authRequest({action: 'restore-session'}, oldStudentCookie);
    expect(restore.statusCode).toBe(401);

    const change = await authRequest({
      action: 'change-password',
      currentPassword: 'old-student-password',
      newPassword: 'different-student-password',
    }, oldStudentCookie);
    expect(change.statusCode).toBe(401);

    const protectedResponse = await protectedRequest(oldStudentCookie);
    expect(protectedResponse.statusCode).toBe(401);
    expect(state.readShadowClasses).not.toHaveBeenCalled();
  });

  it('restricts password reset to active users in the same tenant and preserves the target account', async () => {
    const foreignUser = user('foreign-student', 'STUDENT', 'org-2');
    state.users.set(foreignUser.id, foreignUser);
    const before = setCredential(foreignUser.id, 'foreign-password');
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const denied = await authRequest({action: 'reset-password', targetUserId: foreignUser.id}, adminCookie);

    expect(denied.statusCode).toBe(404);
    expect(state.credentials.get(foreignUser.id)).toEqual(before);
    expect(JSON.stringify(denied.body)).not.toMatch(/password_?hash|temporaryPassword/i);
  });

  it('forces a change only for successful legacy 12345 sign-ins without deactivating the user', async () => {
    const legacyUser = user('legacy-teacher', 'TEACHER');
    state.users.set(legacyUser.id, legacyUser);
    const credential = setCredential(legacyUser.id, '12345');

    const login = await authRequest({email: legacyUser.email, password: '12345'});

    expect(login.statusCode).toBe(200);
    expect(login.body).toMatchObject({success: true, user: {id: legacyUser.id, mustChangePassword: true}});
    expect(state.users.get(legacyUser.id)?.isActive).toBe(true);
    expect(state.credentials.get(legacyUser.id)).toMatchObject({
      passwordHash: credential.passwordHash,
      mustChangePassword: true,
    });
    const loginCookie = login.headers['Set-Cookie']?.split(';')[0] ?? '';
    expect((await protectedRequest(loginCookie)).statusCode).toBe(403);
  });

  it('rejects the shared password after the 60-day cutoff while preserving admin recovery', async () => {
    const legacyUser = user('legacy-student', 'STUDENT');
    state.users.set(legacyUser.id, legacyUser);
    const credential = setCredential(legacyUser.id, '12345');
    vi.stubEnv(
      'LEGACY_SHARED_PASSWORD_TRANSITION_START_AT',
      new Date(Date.now() - 61 * 24 * 60 * 60 * 1000).toISOString(),
    );
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const login = await authRequest({email: legacyUser.email, password: '12345'});
    expect(login.statusCode).toBe(401);
    expect(login.headers['Set-Cookie']).toBeUndefined();
    expect(state.users.get(legacyUser.id)?.isActive).toBe(true);
    expect(state.credentials.get(legacyUser.id)).toEqual(credential);

    const reset = await authRequest({action: 'reset-password', targetUserId: legacyUser.id}, adminCookie);
    expect(reset.statusCode).toBe(200);
    expect(state.credentials.get(legacyUser.id)?.mustChangePassword).toBe(true);
  });

  it('forces a change before day 60 and rejects the shared password at the cutoff', async () => {
    const legacyUser = user('legacy-student', 'STUDENT');
    state.users.set(legacyUser.id, legacyUser);
    setCredential(legacyUser.id, '12345');
    vi.stubEnv(
      'LEGACY_SHARED_PASSWORD_TRANSITION_START_AT',
      new Date(Date.now() - 59 * 24 * 60 * 60 * 1000).toISOString(),
    );

    const beforeCutoff = await authRequest({email: legacyUser.email, password: '12345'});
    expect(beforeCutoff.statusCode).toBe(200);
    expect(beforeCutoff.body).toMatchObject({success: true, user: {mustChangePassword: true}});

    vi.stubEnv(
      'LEGACY_SHARED_PASSWORD_TRANSITION_START_AT',
      new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
    );
    const atCutoff = await authRequest({email: legacyUser.email, password: '12345'});
    expect(atCutoff.statusCode).toBe(401);
    expect(atCutoff.headers['Set-Cookie']).toBeUndefined();
  });

  it('fails closed for the shared password when the transition start is not configured', async () => {
    const legacyUser = user('legacy-student', 'STUDENT');
    state.users.set(legacyUser.id, legacyUser);
    setCredential(legacyUser.id, '12345');
    vi.stubEnv('LEGACY_SHARED_PASSWORD_TRANSITION_START_AT', '');

    const login = await authRequest({email: legacyUser.email, password: '12345'});

    expect(login.statusCode).toBe(503);
    expect(login.headers['Set-Cookie']).toBeUndefined();
    expect(state.users.get(legacyUser.id)?.isActive).toBe(true);
  });

  it('fails closed when the transition start is not a real UTC date', async () => {
    const legacyUser = user('legacy-student', 'STUDENT');
    state.users.set(legacyUser.id, legacyUser);
    setCredential(legacyUser.id, '12345');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    for (const invalidStart of [
      '2025-02-31T00:00:00Z',
      '2025-13-01T00:00:00Z',
      '2025-01-01T24:00:00Z',
      '2025-01-01T00:00:00+00:00',
      '2026-01-02T00:00:00Z',
    ]) {
      vi.stubEnv('LEGACY_SHARED_PASSWORD_TRANSITION_START_AT', invalidStart);

      const login = await authRequest({email: legacyUser.email, password: '12345'});

      expect(login.statusCode, invalidStart).toBe(503);
      expect(login.headers['Set-Cookie'], invalidStart).toBeUndefined();
    }
  });

  it('applies the 60-day window at exact start and cutoff boundaries', async () => {
    const legacyUser = user('legacy-student', 'STUDENT');
    state.users.set(legacyUser.id, legacyUser);
    const startTime = Date.parse('2026-01-01T00:00:00.000Z');
    const durationMs = 60 * 24 * 60 * 60 * 1000;
    vi.useFakeTimers();
    vi.stubEnv('LEGACY_SHARED_PASSWORD_TRANSITION_START_AT', '2026-01-01T00:00:00.000Z');

    for (const [now, expectedStatus] of [
      [startTime, 200],
      [startTime + durationMs - 1, 200],
      [startTime + durationMs, 401],
      [startTime + durationMs + 1, 401],
    ]) {
      vi.setSystemTime(now);
      setCredential(legacyUser.id, '12345');

      const login = await authRequest({email: legacyUser.email, password: '12345'});

      expect(login.statusCode, new Date(now).toISOString()).toBe(expectedStatus);
      if (expectedStatus === 401) expect(login.headers['Set-Cookie']).toBeUndefined();
    }
  });

  it('returns only an active same-tenant student/teacher count to administrators', async () => {
    const legacyStudent = user('legacy-student', 'STUDENT');
    const legacyTeacher = user('legacy-teacher', 'TEACHER');
    const regularStudent = user('regular-student', 'STUDENT');
    const inactiveStudent = {...user('inactive-student', 'STUDENT'), isActive: false};
    const foreignStudent = user('foreign-student', 'STUDENT', 'org-2');
    for (const candidate of [legacyStudent, legacyTeacher, regularStudent, inactiveStudent, foreignStudent]) {
      state.users.set(candidate.id, candidate);
    }
    setCredential(legacyStudent.id, '12345');
    setCredential(legacyTeacher.id, '12345');
    setCredential(regularStudent.id, 'distinct-password');
    setCredential(inactiveStudent.id, '12345');
    setCredential(foreignStudent.id, '12345');
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const summary = await authRequest({action: 'legacy-password-transition-summary'}, adminCookie);

    expect(summary.statusCode).toBe(200);
    expect(summary.body).toEqual({success: true, remainingAccounts: 2});
    expect(summary.headers['Cache-Control']).toBe('no-store');
    expect(JSON.stringify(summary.body)).not.toMatch(/password_?hash|pbkdf2|userId|email|temporaryPassword/i);
  });

  it('shows zero as a numeric count when no eligible account uses the shared password', async () => {
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const summary = await authRequest({action: 'legacy-password-transition-summary'}, adminCookie);

    expect(summary.statusCode).toBe(200);
    expect(summary.body).toEqual({success: true, remainingAccounts: 0});
  });

  it('does not disclose the transition summary to non-admin users', async () => {
    const teacher = user('teacher-1', 'TEACHER');
    state.users.set(teacher.id, teacher);
    const teacherCredential = setCredential(teacher.id, 'teacher-password');
    const teacherCookie = cookie(teacher.id, teacherCredential.passwordHash);

    const summary = await authRequest({action: 'legacy-password-transition-summary'}, teacherCookie);

    expect(summary.statusCode).toBe(403);
    expect(summary.body).toEqual({
      success: false,
      error: 'Bu işlem yalnızca etkin kurum yöneticileri tarafından yapılabilir.',
    });
    expect(state.listAuthCredentialHashesByUserIds).not.toHaveBeenCalled();
  });

  it('rejects reusing the current password, including the legacy shared password', async () => {
    const credential = setCredential('student-1', '12345', true);
    const studentCookie = cookie('student-1', credential.passwordHash);

    const result = await authRequest({
      action: 'change-password',
      currentPassword: '12345',
      newPassword: '12345',
    }, studentCookie);

    expect(result.statusCode).toBe(400);
    expect(result.body).toEqual({success: false, error: 'Yeni şifre mevcut şifrenizle aynı olamaz.'});
    expect(state.credentials.get('student-1')).toEqual(credential);
    expect(state.updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('reissues a credential-bound cookie after password change and preserves remember-me', async () => {
    const credential = setCredential('student-1', 'current-password');
    const oldStudentCookieResponse = response();
    issueSession(oldStudentCookieResponse, {id: 'student-1'}, credential.passwordHash, true);
    const oldStudentCookie = oldStudentCookieResponse.headers['Set-Cookie'].split(';')[0] ?? '';

    const changed = await authRequest({
      action: 'change-password',
      currentPassword: 'current-password',
      newPassword: 'selected-password',
    }, oldStudentCookie);

    expect(changed.statusCode).toBe(200);
    expect(changed.headers['Set-Cookie']).toContain('Max-Age=2592000');
    const newStudentCookie = changed.headers['Set-Cookie']?.split(';')[0] ?? '';
    expect((await protectedRequest(oldStudentCookie)).statusCode).toBe(401);
    expect((await protectedRequest(newStudentCookie)).statusCode).toBe(200);
  });

  it('lets a reset win when a stale password change reaches its CAS afterward', async () => {
    const original = setCredential('student-1', 'original-password');
    const studentCookie = cookie('student-1', original.passwordHash);
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);
    let markChangeStarted!: () => void;
    let releaseChange!: () => void;
    const changeStarted = new Promise<void>((resolve) => { markChangeStarted = resolve; });
    const changeGate = new Promise<void>((resolve) => { releaseChange = resolve; });
    state.updateAuthCredentialIfUnchanged.mockImplementation(async (
      userId: string,
      expectedHash: string,
      expectedMustChangePassword: boolean,
      updates: {passwordHash?: string; mustChangePassword?: boolean},
    ) => {
      if (userId === 'student-1' && updates.mustChangePassword === false) {
        markChangeStarted();
        await changeGate;
      }
      return compareAndSetCredential(userId, expectedHash, expectedMustChangePassword, updates);
    });

    const staleChangePromise = authRequest({
      action: 'change-password',
      currentPassword: 'original-password',
      newPassword: 'student-selected-password',
    }, studentCookie);
    await changeStarted;
    const reset = await authRequest({action: 'reset-password', targetUserId: 'student-1'}, adminCookie);
    releaseChange();
    const staleChange = await staleChangePromise;

    expect(reset.statusCode).toBe(200);
    expect(staleChange.statusCode).toBe(409);
    const finalCredential = state.credentials.get('student-1')!;
    expect(finalCredential.mustChangePassword).toBe(true);
    expect(verifyPbkdf2Password(
      (reset.body as {temporaryPassword: string}).temporaryPassword,
      finalCredential.passwordHash,
    )).toBe(true);
  });

  it('retries reset after a concurrent password change wins the first CAS', async () => {
    const original = setCredential('student-1', 'original-password');
    const studentCookie = cookie('student-1', original.passwordHash);
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);
    let markResetStarted!: () => void;
    let releaseReset!: () => void;
    const resetStarted = new Promise<void>((resolve) => { markResetStarted = resolve; });
    const resetGate = new Promise<void>((resolve) => { releaseReset = resolve; });
    let delayedReset = false;
    state.updateAuthCredentialIfUnchanged.mockImplementation(async (
      userId: string,
      expectedHash: string,
      expectedMustChangePassword: boolean,
      updates: {passwordHash?: string; mustChangePassword?: boolean},
    ) => {
      if (userId === 'student-1' && updates.mustChangePassword === true && !delayedReset) {
        delayedReset = true;
        markResetStarted();
        await resetGate;
      }
      return compareAndSetCredential(userId, expectedHash, expectedMustChangePassword, updates);
    });

    const resetPromise = authRequest({action: 'reset-password', targetUserId: 'student-1'}, adminCookie);
    await resetStarted;
    const change = await authRequest({
      action: 'change-password',
      currentPassword: 'original-password',
      newPassword: 'student-selected-password',
    }, studentCookie);
    releaseReset();
    const reset = await resetPromise;

    expect(change.statusCode).toBe(200);
    expect(reset.statusCode).toBe(200);
    expect(state.updateAuthCredentialIfUnchanged).toHaveBeenCalledTimes(3);
    const finalCredential = state.credentials.get('student-1')!;
    expect(finalCredential.mustChangePassword).toBe(true);
    expect(verifyPbkdf2Password(
      (reset.body as {temporaryPassword: string}).temporaryPassword,
      finalCredential.passwordHash,
    )).toBe(true);
  });

  it('recovers a concurrent first credential insert before applying the reset', async () => {
    const competingHash = hashPbkdf2Password('another-request-password');
    state.createAuthCredential.mockImplementationOnce(async (userId: string) => {
      state.credentials.set(userId, {
        userId,
        passwordHash: competingHash,
        mustChangePassword: false,
      });
      throw new Error('unique constraint conflict');
    });
    const adminCookie = cookie('admin-1', state.credentials.get('admin-1')!.passwordHash);

    const reset = await authRequest({action: 'reset-password', targetUserId: 'student-1'}, adminCookie);

    expect(reset.statusCode).toBe(200);
    expect(state.createAuthCredential).toHaveBeenCalledOnce();
    const finalCredential = state.credentials.get('student-1')!;
    expect(finalCredential.mustChangePassword).toBe(true);
    expect(verifyPbkdf2Password(
      (reset.body as {temporaryPassword: string}).temporaryPassword,
      finalCredential.passwordHash,
    )).toBe(true);
  });
});
