import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import authHandler from '../../api/auth';
import sheetsHandler from '../../api/sheets';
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

function sessionCookie(userId: string): string {
  const result = response();
  issueSession(result, {id: userId});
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
    const cookie = sessionCookie(userId);

    const blocked = response();
    await sheetsHandler({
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

    const changed = response();
    await authHandler({
      method: 'POST',
      headers: {cookie},
      body: {action: 'change-password', newPassword: 'user-selected-password'},
    }, changed);
    expect(changed.statusCode).toBe(200);
    expect(changed.body).toMatchObject({success: true, user: {id: userId, mustChangePassword: false}});
    expect(updateForcedChangeAuthCredentialByUserIdMock).toHaveBeenCalledWith(
      userId,
      expect.stringMatching(/^pbkdf2\$120000\$/),
    );

    const allowed = response();
    await sheetsHandler({
      method: 'POST',
      headers: {cookie},
      body: {entity: 'Kurumlar', action: 'list', role: 'ADMIN', id: 'spoofed-user'},
    }, allowed);
    expect(allowed.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining(`"authenticatedUserId":"${userId}"`),
      }),
    );
  });
});
