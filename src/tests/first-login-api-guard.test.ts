import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import authHandler from '../../api/auth';
import dataHandler from '../../api/data';
import {hashPbkdf2Password} from '../../api/_lib/authCrypto';
import {issueSession} from '../../api/_lib/session';

const {
  findAuthCredentialByUserIdMock,
  findAuthUserByIdMock,
  findMustChangePasswordByUserIdMock,
  updateForcedChangeAuthCredentialByUserIdMock,
} = vi.hoisted(() => ({
  findAuthCredentialByUserIdMock: vi.fn(),
  findAuthUserByIdMock: vi.fn(),
  findMustChangePasswordByUserIdMock: vi.fn(),
  updateForcedChangeAuthCredentialByUserIdMock: vi.fn(),
}));

vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {
    ...actual,
    findAuthCredentialByUserId: findAuthCredentialByUserIdMock,
    findAuthUserById: findAuthUserByIdMock,
    findMustChangePasswordByUserId: findMustChangePasswordByUserIdMock,
    updateForcedChangeAuthCredentialByUserId: updateForcedChangeAuthCredentialByUserIdMock,
  };
});

type ResponseMock = {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string>;
  status: (code: number) => ResponseMock;
  json: (body: unknown) => ResponseMock;
  setHeader: (name: string, value: string) => void;
};

function response(): ResponseMock {
  const result: ResponseMock = {
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(name, value) { this.headers[name] = value; },
  };
  return result;
}

async function sessionCookie(userId: string): Promise<string> {
  const result = response();
  await issueSession(result, {id: userId});
  return result.headers['Set-Cookie'].split(';')[0];
}

describe('server-side first-login API guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('AUTH_SESSION_SECRET', 'first-login-guard-test-secret');
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', 'test-assertion-secret');
    vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ['ADMIN', 'admin-1'],
    ['TEACHER', 'teacher-1'],
    ['STUDENT', 'student-1'],
  ])('blocks protected APIs until the %s password is changed', async (role, userId) => {
    const user = {
      id: userId,
      organizationId: 'kurum-1',
      email: `${role.toLowerCase()}@example.test`,
      displayName: `Test ${role}`,
      role,
      isActive: true,
    };
    let credential = {
      userId,
      passwordHash: hashPbkdf2Password('temporary-password'),
      mustChangePassword: true,
    };
    findAuthUserByIdMock.mockImplementation(async (id: string) => id === userId ? user : null);
    findAuthCredentialByUserIdMock.mockImplementation(async (id: string) => id === userId ? credential : null);
    findMustChangePasswordByUserIdMock.mockImplementation(async (id: string) =>
      id === userId ? credential.mustChangePassword : null);
    updateForcedChangeAuthCredentialByUserIdMock.mockImplementation(async (id: string, passwordHash: string) => {
      if (id !== userId || !credential.mustChangePassword) return null;
      credential = {userId: id, passwordHash, mustChangePassword: false};
      return credential;
    });

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => JSON.stringify({success: true, data: []}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const cookie = await sessionCookie(userId);

    const blocked = response();
    await dataHandler({
      method: 'POST',
      headers: {cookie},
      body: {entity: 'Kurumlar', action: 'list', role: 'ADMIN', id: 'spoofed-user'},
    }, blocked);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.body).toEqual({
      success: false,
      error: 'Password change required.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    expect(findMustChangePasswordByUserIdMock).toHaveBeenCalledWith(userId);
    expect(fetchMock).not.toHaveBeenCalled();

    const before = {...credential};
    for (const currentPassword of [undefined, 'not-the-right-password']) {
      const denied = response();
      await authHandler({method:'POST', headers:{cookie},
        body:{action:'change-password', currentPassword, newPassword:'user-selected-password'}}, denied);
      expect(denied.statusCode).toBe(401);
      expect(credential).toEqual(before);
      expect(updateForcedChangeAuthCredentialByUserIdMock).not.toHaveBeenCalled();
    }
    const changed = response();
    await authHandler({
      method: 'POST',
      headers: {cookie},
      body: {action: 'change-password', currentPassword: 'temporary-password', newPassword: 'user-selected-password'},
    }, changed);
    expect(changed.statusCode).toBe(200);
    expect(changed.body).toMatchObject({success: true, user: {id: userId, mustChangePassword: false}});
    expect(updateForcedChangeAuthCredentialByUserIdMock).toHaveBeenCalledWith(
      userId,
      expect.stringMatching(/^pbkdf2\$120000\$/),
      before.passwordHash,
    );

    const allowed = response();
    await dataHandler({
      method: 'POST',
      headers: {cookie},
      body: {entity: 'Kurumlar', action: 'list', role: 'ADMIN', id: 'spoofed-user'},
    }, allowed);
    expect(allowed.statusCode).toBe(410);
    if (role === 'ADMIN') {
      for (const action of ['data-management-preview','data-management-execute']) {
        for (const operation of ['STUDENT_PASSWORD_RESET','TEACHER_PASSWORD_RESET']) {
          const retired = response();
          await dataHandler({method:'POST',headers:{cookie},body:{action,data:{operation}}},retired);
          expect(retired.statusCode).toBe(403);
        }
      }
    }
    expect(allowed.body).toEqual({
      success: false, error: 'Eski veri erişim işlemi artık desteklenmiyor.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a protected API request replaying a session after logout', async () => {
    const cookie = await sessionCookie('admin-1');
    const logout = response();
    await authHandler({method: 'POST', headers: {cookie}, body: {action: 'logout'}}, logout);
    expect(logout.statusCode).toBe(200);

    const replay = response();
    await dataHandler({
      method: 'POST',
      headers: {cookie},
      body: {entity: 'Kurumlar', action: 'list'},
    }, replay);

    expect(replay.statusCode).toBe(401);
    expect(findMustChangePasswordByUserIdMock).not.toHaveBeenCalled();
  });
});
