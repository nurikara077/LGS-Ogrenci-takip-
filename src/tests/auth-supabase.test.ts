import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {issueSession, sessionUserId} from '../../api/_lib/session';
import {hashPbkdf2Password, verifyPbkdf2Password} from '../../api/_lib/authCrypto';
import {SupabaseAuthRepositoryError} from '../../api/_lib/supabaseAuthRepository.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';

const {
  createAuthCredential,
  createSupabaseStudent,
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  listAuthCredentialHashesByUserIds,
  listAuthUsersByOrganization,
  updateAuthCredentialIfUnchanged,
} = vi.hoisted(() => ({
  createAuthCredential: vi.fn(),
  createSupabaseStudent: vi.fn(),
  createAuthUserWithCredential: vi.fn(),
  findAuthCredentialByUserId: vi.fn(),
  findAuthUserByEmail: vi.fn(),
  findAuthUserById: vi.fn(),
  listAuthCredentialHashesByUserIds: vi.fn(),
  listAuthUsersByOrganization: vi.fn(),
  updateAuthCredentialIfUnchanged: vi.fn(),
}));

vi.mock('../../api/_lib/supabaseAuthRepository.js', () => ({
  createAuthCredential,
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  listAuthCredentialHashesByUserIds,
  listAuthUsersByOrganization,
  SupabaseAuthRepositoryError: class SupabaseAuthRepositoryError extends Error {},
  updateAuthCredentialIfUnchanged,
}));

vi.mock('../../api/_lib/supabaseStudentsRepository.js', () => ({
  createSupabaseStudent,
  StudentCreationRequestError: class StudentCreationRequestError extends Error {
    statusCode = 400;
  },
}));

import authHandler from '../../api/auth';

const ADMIN_PASSWORD_HASH = hashPbkdf2Password('correct-password');

type ResponseMock = {
  statusCode?: number;
  body?: unknown;
  cookie?: string;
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
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      if (name.toLowerCase() === 'set-cookie') this.cookie = value;
    },
  };
  return result;
}

function adminUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'admin-1',
    organizationId: 'org-server',
    email: 'admin@example.test',
    displayName: 'Server Admin',
    role: 'ADMIN',
    isActive: true,
    ...overrides,
  };
}

function teacherUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'teacher-1',
    organizationId: 'teacher-org',
    email: 'teacher@example.test',
    displayName: 'Server Teacher',
    role: 'TEACHER',
    isActive: true,
    ...overrides,
  };
}

function login(body: Record<string, unknown>, headers?: Record<string, string>) {
  const result = response();
  return authHandler({method: 'POST', body, headers}, result).then(() => result);
}

function sessionCookie(userId: string, passwordHash = ADMIN_PASSWORD_HASH): string {
  let cookie = '';
  issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: userId}, passwordHash);
  return cookie;
}

function authenticatedRequest(body: Record<string, unknown>, userId = 'admin-1', passwordHash = ADMIN_PASSWORD_HASH) {
  const result = response();
  return authHandler({method: 'POST', body, headers: {cookie: sessionCookie(userId, passwordHash)}}, result).then(() => result);
}

function requestWithSessionCookie(body: Record<string, unknown>, cookie: string) {
  const result = response();
  return authHandler({method: 'POST', body, headers: {cookie}}, result).then(() => result);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('AUTH_SESSION_SECRET', 'auth-test-secret');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', 'admin@example.test');
  vi.stubEnv('ADMIN_PASSWORD_HASH', '');
  vi.stubEnv('LEGACY_SHARED_PASSWORD_TRANSITION_START_AT', new Date(Date.now() - 1000).toISOString());
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'should-not-be-used');
  findAuthUserByEmail.mockImplementation(async (email: string) =>
    email === 'admin@example.test' ? adminUser() : null);
  findAuthUserById.mockResolvedValue(adminUser());
  listAuthUsersByOrganization.mockResolvedValue([]);
  createAuthUserWithCredential.mockResolvedValue({
    id: 'student-1',
    organizationId: 'org-server',
    email: 'new.student@tarhankoleji.k12.tr',
    displayName: 'New Student',
    role: 'STUDENT',
    isActive: true,
  });
  createSupabaseStudent.mockResolvedValue({
    user: {
      id: 'user-student-1',
      email: 'new.student@tarhankoleji.k12.tr',
      fullName: 'New Student',
      role: 'STUDENT',
      organizationId: 'org-server',
      createdAt: '2026-09-28T00:00:00.000Z',
      isActive: true,
      mustChangePassword: true,
    },
    studentProfile: {
      id: 'sp-student-1',
      userId: 'user-student-1',
      organizationId: 'org-server',
      classId: 'class-1',
      studentNumber: '123',
    },
    initialPassword: 'unique-student-temporary-password',
  });
  findAuthCredentialByUserId.mockResolvedValue({
    userId: 'admin-1',
    passwordHash: ADMIN_PASSWORD_HASH,
    mustChangePassword: false,
  });
  updateAuthCredentialIfUnchanged.mockImplementation(async (
    userId: string,
    expectedHash: string,
    expectedMustChangePassword: boolean,
    updates: Record<string, unknown>,
  ) => {
    const current = await findAuthCredentialByUserId(userId);
    if (!current || current.passwordHash !== expectedHash
      || current.mustChangePassword !== expectedMustChangePassword) return null;
    return {...current, ...updates};
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('/api/auth Supabase user writes', () => {
  it('routes create-student through the authenticated server flow and returns only its temporary password', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await authenticatedRequest({
      action: 'create-student',
      fullName: 'New Student',
      email: 'new.student@tarhankoleji.k12.tr',
      organizationId: 'forged-org',
      teacherId: 'forged-teacher',
      passwordHash: 'forged-hash',
      isIndependent: false,
      classId: 'class-1',
      phone: '555-1111',
      parentPhone: '555-2222',
      notes: 'Student note',
    });

    expect(result.statusCode).toBe(200);
    expect(createSupabaseStudent).toHaveBeenCalledWith(
      'admin-1',
      expect.objectContaining({
        fullName: 'New Student',
        email: 'new.student@tarhankoleji.k12.tr',
        classId: 'class-1',
        phone: '555-1111',
        parentPhone: '555-2222',
        notes: 'Student note',
        isIndependent: false,
      }),
    );
    expect(createSupabaseStudent.mock.calls[0]?.[1]).not.toHaveProperty('passwordHash');
    expect(result.body).toMatchObject({
      success: true,
      user: {id: 'user-student-1', mustChangePassword: true},
      studentProfile: {id: 'sp-student-1', userId: 'user-student-1'},
      initialPassword: 'unique-student-temporary-password',
    });
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash|pbkdf2/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 401 when the session actor cannot be authenticated before student creation writes', async () => {
    createSupabaseStudent.mockRejectedValueOnce(
      new SupabaseActorAuthenticationError('Authenticated user is inactive.'),
    );
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await authenticatedRequest({
      action: 'create-student',
      fullName: 'New Student',
      classId: 'class-1',
      isIndependent: false,
    });

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Authenticated user is not valid.'});
    expect(createSupabaseStudent).toHaveBeenCalledWith('admin-1', expect.any(Object));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates student users and credentials in Supabase without returning the password hash', async () => {
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : null);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await authenticatedRequest({
      action: 'create-user',
      id: 'student-1',
      fullName: 'New Student',
      role: 'STUDENT',
      organizationId: 'org-server',
    });

    expect(result.statusCode).toBe(200);
    expect(listAuthUsersByOrganization).toHaveBeenCalledWith('org-server');
    expect(createAuthUserWithCredential).toHaveBeenCalledOnce();
    expect(createAuthUserWithCredential).toHaveBeenCalledWith(expect.objectContaining({
      id: 'student-1',
      organizationId: 'org-server',
      email: 'new.student@tarhankoleji.k12.tr',
      displayName: 'New Student',
      role: 'STUDENT',
    }), expect.stringMatching(/^pbkdf2\$120000\$/), true);
    expect(result.body).toMatchObject({
      success: true,
      created: true,
      user: {id: 'student-1', mustChangePassword: true},
    });
    const temporaryPassword = (result.body as {initialPassword: string}).initialPassword;
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(temporaryPassword).not.toBe('12345');
    expect(verifyPbkdf2Password(
      temporaryPassword,
      String(createAuthUserWithCredential.mock.calls[0]?.[1]),
    )).toBe(true);
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied organization that differs from the authenticated actor tenant', async () => {
    const result = await authenticatedRequest({
      action: 'create-user',
      fullName: 'Foreign Student',
      role: 'STUDENT',
      organizationId: 'foreign-org',
    });

    expect(result.statusCode).toBe(403);
    expect(listAuthUsersByOrganization).not.toHaveBeenCalled();
    expect(createAuthUserWithCredential).not.toHaveBeenCalled();
  });

  it('uses the repository rollback path when credential creation fails', async () => {
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : null);
    createAuthUserWithCredential.mockRejectedValue(new SupabaseAuthRepositoryError());

    const result = await authenticatedRequest({
      action: 'create-user',
      id: 'student-failed',
      fullName: 'Failed Student',
      role: 'STUDENT',
    });

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({success: false, error: 'Kimlik doğrulama servisi kullanılamıyor.'});
    expect(createAuthUserWithCredential).toHaveBeenCalledOnce();
  });

  it('uses a tenant-scoped list to suffix duplicate student email addresses', async () => {
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : null);
    listAuthUsersByOrganization.mockResolvedValue([{
      id: 'existing-student',
      organizationId: 'org-server',
      email: 'new.student@tarhankoleji.k12.tr',
      displayName: 'New Student',
      role: 'STUDENT',
      isActive: true,
    }]);

    await authenticatedRequest({
      action: 'create-user',
      id: 'student-2',
      fullName: 'New Student',
      role: 'STUDENT',
    });

    expect(listAuthUsersByOrganization).toHaveBeenCalledTimes(1);
    expect(findAuthUserByEmail).toHaveBeenCalledWith('new.student2@tarhankoleji.k12.tr');
    expect(createAuthUserWithCredential).toHaveBeenCalledWith(
      expect.objectContaining({email: 'new.student2@tarhankoleji.k12.tr'}),
      expect.any(String),
      true,
    );
  });

  it.each([
    ['student', adminUser({id: 'student-target', role: 'STUDENT', organizationId: 'org-server'})],
    ['teacher', teacherUser({id: 'teacher-target', organizationId: 'org-server'})],
  ])('lets an active same-tenant admin reset a %s with a one-time password', async (_role, target) => {
    const previousHash = hashPbkdf2Password('previous-password');
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : userId === target.id ? target : null);
    findAuthCredentialByUserId.mockImplementation(async (userId: string) => userId === 'admin-1'
      ? {userId, passwordHash: ADMIN_PASSWORD_HASH, mustChangePassword: false}
      : {userId, passwordHash: previousHash, mustChangePassword: false});

    const result = await authenticatedRequest({
      action: 'reset-password',
      targetUserId: target.id,
      id: 'foreign-actor-id',
    });
    const temporaryPassword = (result.body as {temporaryPassword: string}).temporaryPassword;

    expect(result.statusCode).toBe(200);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(updateAuthCredentialIfUnchanged).toHaveBeenCalledOnce();
    const [updatedUserId, expectedHash, expectedMustChange, updates] = updateAuthCredentialIfUnchanged.mock.calls[0] as [
      string,
      string,
      boolean,
      {passwordHash: string; mustChangePassword: boolean},
    ];
    expect(updatedUserId).toBe(target.id);
    expect(expectedHash).toBe(previousHash);
    expect(expectedMustChange).toBe(false);
    expect(updates.mustChangePassword).toBe(true);
    expect(verifyPbkdf2Password(temporaryPassword, updates.passwordHash)).toBe(true);
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash|pbkdf2/i);
  });

  it('lets an active same-tenant admin provision a missing legacy credential with a forced change', async () => {
    const target = adminUser({id: 'legacy-student', role: 'STUDENT', organizationId: 'org-server'});
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : userId === target.id ? target : null);
    findAuthCredentialByUserId.mockImplementation(async (userId: string) => userId === 'admin-1'
      ? {userId, passwordHash: ADMIN_PASSWORD_HASH, mustChangePassword: false}
      : null);
    createAuthCredential.mockImplementation(async (userId: string, passwordHash: string, mustChangePassword: boolean) => ({
      userId,
      passwordHash,
      mustChangePassword,
    }));

    const result = await authenticatedRequest({
      action: 'reset-password',
      targetUserId: target.id,
    });
    const temporaryPassword = (result.body as {temporaryPassword: string}).temporaryPassword;

    expect(result.statusCode).toBe(200);
    expect(createAuthCredential).toHaveBeenCalledOnce();
    const [createdUserId, passwordHash, mustChangePassword] = createAuthCredential.mock.calls[0] as [
      string,
      string,
      boolean,
    ];
    expect(createdUserId).toBe(target.id);
    expect(mustChangePassword).toBe(true);
    expect(verifyPbkdf2Password(temporaryPassword, passwordHash)).toBe(true);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('rejects password resets initiated by teachers', async () => {
    const teacher = teacherUser({organizationId: 'org-server'});
    const teacherHash = hashPbkdf2Password('teacher-password');
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash: teacherHash,
      mustChangePassword: false,
    });

    const result = await authenticatedRequest({
      action: 'reset-password',
      targetUserId: 'student-1',
    }, teacher.id, teacherHash);

    expect(result.statusCode).toBe(403);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it.each([
    ['a user from another organization', teacherUser({id: 'foreign-teacher', organizationId: 'foreign-org'})],
    ['an administrator account', adminUser({id: 'other-admin', organizationId: 'org-server'})],
  ])('does not let an admin reset %s', async (_description, target) => {
    findAuthUserById.mockImplementation(async (userId: string) =>
      userId === 'admin-1' ? adminUser() : userId === target.id ? target : null);

    const result = await authenticatedRequest({
      action: 'reset-password',
      targetUserId: target.id,
    });

    expect(result.statusCode).toBe(404);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('changes only the authenticated user password and clears must_change_password', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'correct-password',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(200);
    expect(findAuthUserById).toHaveBeenCalledWith('admin-1');
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('admin-1');
    expect(updateAuthCredentialIfUnchanged).toHaveBeenCalledWith(
      'admin-1',
      ADMIN_PASSWORD_HASH,
      false,
      expect.objectContaining({
        passwordHash: expect.stringMatching(/^pbkdf2\$120000\$/),
        mustChangePassword: false,
      }),
    );
    expect(result.body).toMatchObject({success: true, user: {id: 'admin-1', mustChangePassword: false}});
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows a verified forced-change session to replace its temporary PBKDF2 password', async () => {
    const teacher = teacherUser();
    const temporaryPassword = 'per-user-temporary-password';
    const newPassword = 'teacher-selected-new-password';
    let storedCredential = {
      userId: teacher.id,
      passwordHash: hashPbkdf2Password(temporaryPassword),
      mustChangePassword: true,
    };
    findAuthUserByEmail.mockImplementation(async (email: string) => email === teacher.email ? teacher : null);
    findAuthUserById.mockImplementation(async (userId: string) => userId === teacher.id ? teacher : null);
    findAuthCredentialByUserId.mockImplementation(async (userId: string) =>
      userId === teacher.id ? storedCredential : null);
    updateAuthCredentialIfUnchanged.mockImplementation(async (
      userId: string,
      expectedHash: string,
      expectedMustChange: boolean,
      updates: {passwordHash: string; mustChangePassword: boolean},
    ) => {
      if (userId !== teacher.id || storedCredential.passwordHash !== expectedHash
        || storedCredential.mustChangePassword !== expectedMustChange) return null;
      storedCredential = {
        userId,
        ...updates,
      };
      return storedCredential;
    });

    const initialLogin = await login({email: teacher.email, password: temporaryPassword});
    expect(initialLogin.statusCode).toBe(200);
    expect(initialLogin.body).toMatchObject({user: {id: teacher.id, mustChangePassword: true}});
    const cookie = initialLogin.cookie?.split(';')[0];
    expect(cookie).toBeTruthy();

    const changed = await requestWithSessionCookie({
      action: 'change-password',
      currentPassword: temporaryPassword,
      newPassword,
    }, cookie!);

    expect(changed.statusCode).toBe(200);
    expect(changed.body).toMatchObject({success: true, user: {id: teacher.id, mustChangePassword: false}});
    expect(updateAuthCredentialIfUnchanged).toHaveBeenCalledWith(
      teacher.id,
      expect.stringMatching(/^pbkdf2\$120000\$/),
      true,
      expect.objectContaining({
        mustChangePassword: false,
        passwordHash: expect.stringMatching(/^pbkdf2\$120000\$/),
      }),
    );
    expect(verifyPbkdf2Password(temporaryPassword, storedCredential.passwordHash)).toBe(false);
    expect(verifyPbkdf2Password(newPassword, storedCredential.passwordHash)).toBe(true);

    const oldLogin = await login({email: teacher.email, password: temporaryPassword});
    expect(oldLogin.statusCode).toBe(401);
    const newLogin = await login({email: teacher.email, password: newPassword});
    expect(newLogin.statusCode).toBe(200);
    expect(newLogin.body).toMatchObject({user: {id: teacher.id, mustChangePassword: false}});
  });

  it('allows only one concurrent forced password change to succeed', async () => {
    const teacher = teacherUser();
    const temporaryPassword = 'per-user-temporary-password';
    const firstNewPassword = 'first-selected-new-password';
    const secondNewPassword = 'second-selected-new-password';
    let storedCredential = {
      userId: teacher.id,
      passwordHash: hashPbkdf2Password(temporaryPassword),
      mustChangePassword: true,
    };
    findAuthUserByEmail.mockImplementation(async (email: string) => email === teacher.email ? teacher : null);
    findAuthUserById.mockImplementation(async (userId: string) => userId === teacher.id ? teacher : null);
    findAuthCredentialByUserId.mockImplementation(async (userId: string) =>
      userId === teacher.id ? storedCredential : null);
    updateAuthCredentialIfUnchanged.mockImplementation(async (
      userId: string,
      expectedHash: string,
      expectedMustChange: boolean,
      updates: {passwordHash: string; mustChangePassword: boolean},
    ) => {
      if (userId !== teacher.id || storedCredential.passwordHash !== expectedHash
        || storedCredential.mustChangePassword !== expectedMustChange) return null;
      storedCredential = {userId, ...updates};
      return storedCredential;
    });
    const cookie = sessionCookie(teacher.id, storedCredential.passwordHash);

    const results = await Promise.all([
      requestWithSessionCookie({action: 'change-password', currentPassword: temporaryPassword, newPassword: firstNewPassword}, cookie),
      requestWithSessionCookie({action: 'change-password', currentPassword: temporaryPassword, newPassword: secondNewPassword}, cookie),
    ]);

    expect(results.filter((result) => result.statusCode === 200)).toHaveLength(1);
    expect(results.filter((result) => result.statusCode === 409)).toHaveLength(1);
    expect(storedCredential.mustChangePassword).toBe(false);
    expect(
      verifyPbkdf2Password(firstNewPassword, storedCredential.passwordHash)
      || verifyPbkdf2Password(secondNewPassword, storedCredential.passwordHash),
    ).toBe(true);
    expect(updateAuthCredentialIfUnchanged).toHaveBeenCalledTimes(2);
  });

  it('fails closed when a forced password change no longer matches the credential state', async () => {
    const teacher = teacherUser();
    const passwordHash = hashPbkdf2Password('temporary-password');
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash,
      mustChangePassword: true,
    });
    updateAuthCredentialIfUnchanged.mockResolvedValue(null);

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'temporary-password',
      newPassword: 'selected-new-password',
    }, teacher.id, passwordHash);

    expect(result.statusCode).toBe(409);
    expect(result.body).toEqual({
      success: false,
      error: 'Password change is no longer available. Sign in again.',
    });
    expect(updateAuthCredentialIfUnchanged).toHaveBeenCalledWith(
      teacher.id,
      passwordHash,
      true,
      expect.objectContaining({mustChangePassword: false}),
    );
  });

  it('rejects a forced password change without the correct temporary password', async () => {
    const teacher = teacherUser();
    const passwordHash = hashPbkdf2Password('temporary-password');
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash,
      mustChangePassword: true,
    });

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'wrong-temporary-password',
      newPassword: 'selected-new-password',
    }, teacher.id, passwordHash);

    expect(result.statusCode).toBe(401);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('returns a generic error when a forced password change fails internally', async () => {
    const teacher = teacherUser();
    const passwordHash = hashPbkdf2Password('temporary-password');
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash,
      mustChangePassword: true,
    });
    updateAuthCredentialIfUnchanged.mockRejectedValue(new Error('private internal diagnostic'));

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'temporary-password',
      newPassword: 'selected-new-password',
    }, teacher.id, passwordHash);

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({success: false, error: 'Kimlik doğrulama servisi kullanılamıyor.'});
    expect(JSON.stringify(result.body)).not.toContain('private internal diagnostic');
  });

  it('rejects change-password without an authenticated session', async () => {
    const result = await login({
      action: 'change-password',
      id: 'admin-1',
      email: 'admin@example.test',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(401);
    expect(findAuthUserById).not.toHaveBeenCalled();
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('rejects a wrong current password without updating credentials', async () => {
    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'wrong-password',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(401);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('does not allow changing another user credential', async () => {
    const result = await authenticatedRequest({
      action: 'change-password',
      id: 'another-user',
      currentPassword: 'correct-password',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(403);
    expect(findAuthUserById).not.toHaveBeenCalled();
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });

  it('does not allow a session user to target another account by email', async () => {
    const result = await authenticatedRequest({
      action: 'change-password',
      email: 'teacher@example.test',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(403);
    expect(updateAuthCredentialIfUnchanged).not.toHaveBeenCalled();
  });
});

describe('/api/auth Supabase login and session restore', () => {
  it('restores a remembered student on a later day without resubmitting credentials', async () => {
    const student = adminUser({id: 'remembered-student', role: 'STUDENT', displayName: 'Öğrenci'});
    findAuthUserByEmail.mockResolvedValue(student);
    findAuthUserById.mockResolvedValue(student);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: student.id,
      passwordHash: hashPbkdf2Password('student-password'),
      mustChangePassword: false,
    });
    vi.useFakeTimers();
    try {
      const result = await login({email: student.email, password: 'student-password', rememberMe: true});
      expect(result.statusCode).toBe(200);
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
      const restored = await login({action: 'restore-session'}, {cookie: result.cookie!.split(';')[0]});
      expect(restored.statusCode).toBe(200);
      expect(restored.body).toMatchObject({success: true, user: {id: student.id, role: 'STUDENT'}});
      const logout = await login({action: 'logout'}, {cookie: result.cookie!.split(';')[0]});
      expect(logout.cookie).toContain('Max-Age=0');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([true, false, undefined, 'true'])('honors only an explicit rememberMe boolean (%s)', async (rememberMe) => {
    const result = await login({email: 'admin@example.test', password: 'correct-password', rememberMe});
    expect(result.statusCode).toBe(200);
    expect(result.cookie).toContain(`Max-Age=${rememberMe === true ? 2592000 : 28800}`);
    expect(sessionUserId({headers: {cookie: result.cookie?.split(';')[0]}})).toBe('admin-1');
  });

  it('authenticates an active ADMIN, normalizes its frontend role, and issues a session for the database ID', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await login({email: ' ADMIN@EXAMPLE.TEST ', password: 'correct-password'});
    const payload = result.body as {success: boolean; user: Record<string, unknown>};

    expect(result.statusCode).toBe(200);
    expect(payload.user).toMatchObject({
      id: 'admin-1',
      email: 'admin@example.test',
      role: 'INSTITUTE_ADMIN',
      organizationId: 'org-server',
      isActive: true,
      mustChangePassword: false,
    });
    expect(result.cookie).toContain('ogrenci_takip_session=');
    expect(sessionUserId({headers: {cookie: result.cookie?.split(';')[0]}})).toBe('admin-1');
    expect(findAuthUserByEmail).toHaveBeenCalledWith('admin@example.test');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('authenticates an active TEACHER and ignores client role, tenant, and user ID', async () => {
    findAuthUserByEmail.mockResolvedValue(teacherUser());
    findAuthCredentialByUserId.mockResolvedValue({
      userId: 'teacher-1',
      passwordHash: hashPbkdf2Password('teacher-password'),
      mustChangePassword: true,
    });
    const result = await login({
      email: 'TEACHER@EXAMPLE.TEST',
      password: 'teacher-password',
      id: 'client-forged-id',
      userId: 'client-user-id',
      role: 'ADMIN',
      organizationId: 'forged-tenant',
    });
    const payload = result.body as {user: Record<string, unknown>};

    expect(result.statusCode).toBe(200);
    expect(payload.user).toMatchObject({
      id: 'teacher-1',
      role: 'TEACHER',
      organizationId: 'teacher-org',
      mustChangePassword: true,
    });
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('teacher-1');
  });

  it('accepts a legacy initial password only when it matches the stored credential hash', async () => {
    const legacyStudent = adminUser({
      id: 'legacy-student',
      role: 'STUDENT',
      email: 'legacy-student@example.test',
      displayName: 'Legacy Student',
    });
    findAuthUserByEmail.mockResolvedValue(legacyStudent);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: legacyStudent.id,
      passwordHash: hashPbkdf2Password('12345'),
      mustChangePassword: true,
    });

    const correctPassword = await login({email: legacyStudent.email, password: '12345'});
    const incorrectPassword = await login({email: legacyStudent.email, password: 'not-the-legacy-password'});

    expect(correctPassword.statusCode).toBe(200);
    expect(correctPassword.body).toMatchObject({
      success: true,
      user: {id: legacyStudent.id, role: 'STUDENT', mustChangePassword: true},
    });
    expect(incorrectPassword.statusCode).toBe(401);
  });

  it('maps the persisted INSTITUTE_ADMIN role to the same frontend ADMIN role', async () => {
    findAuthUserByEmail.mockResolvedValue(adminUser({role: 'INSTITUTE_ADMIN'}));
    const result = await login({email: 'admin@example.test', password: 'correct-password'});

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({user: {role: 'INSTITUTE_ADMIN'}});
  });

  it.each([
    ['wrong password', async () => {
      findAuthCredentialByUserId.mockResolvedValue({
        userId: 'admin-1', passwordHash: hashPbkdf2Password('different'), mustChangePassword: false,
      });
      return login({email: 'admin@example.test', password: 'wrong'});
    }],
    ['missing user', async () => {
      findAuthUserByEmail.mockResolvedValue(null);
      return login({email: 'missing@example.test', password: 'anything'});
    }],
    ['missing credential', async () => {
      findAuthCredentialByUserId.mockResolvedValue(null);
      return login({email: 'admin@example.test', password: 'correct-password'});
    }],
    ['inactive user', async () => {
      findAuthUserByEmail.mockResolvedValue(adminUser({isActive: false}));
      return login({email: 'admin@example.test', password: 'correct-password'});
    }],
    ['invalid role', async () => {
      findAuthUserByEmail.mockResolvedValue(adminUser({role: 'COORDINATOR'}));
      return login({email: 'admin@example.test', password: 'correct-password'});
    }],
    ['missing organization', async () => {
      findAuthUserByEmail.mockResolvedValue(adminUser({organizationId: null}));
      return login({email: 'admin@example.test', password: 'correct-password'});
    }],
  ])('rejects %s with the generic authentication response', async (_name, run) => {
    const result = await run();
    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
  });

  it('keeps configured ADMIN hash as an alternative only after an active Supabase ADMIN and credential are resolved', async () => {
    vi.stubEnv('ADMIN_PASSWORD_HASH', hashPbkdf2Password('configured-password'));
    findAuthCredentialByUserId.mockResolvedValue({
      userId: 'admin-1', passwordHash: hashPbkdf2Password('other-password'), mustChangePassword: false,
    });
    const success = await login({email: 'admin@example.test', password: 'configured-password'});
    expect(success.statusCode).toBe(200);

    findAuthUserByEmail.mockResolvedValue(adminUser({isActive: false}));
    const inactive = await login({email: 'admin@example.test', password: 'configured-password'});
    expect(inactive.statusCode).toBe(401);
  });

  it('uses the same generic denial when the user is missing or the password is wrong', async () => {
    const wrongPassword = await login({email: 'admin@example.test', password: 'wrong'});
    findAuthUserByEmail.mockResolvedValue(null);
    const missingUser = await login({email: 'not-found@example.test', password: 'wrong'});

    expect(wrongPassword.body).toEqual(missingUser.body);
  });

  it('returns a controlled service error for Supabase read failures without falling back to Sheets', async () => {
    findAuthUserByEmail.mockRejectedValue(new Error('private database details'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await login({email: 'admin@example.test', password: 'correct-password'});

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({success: false, error: 'Kimlik doğrulama servisi kullanılamıyor.'});
    expect(JSON.stringify(result.body)).not.toContain('private database details');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('restores an active user by session ID and returns no password hash', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    let cookie = '';
    issueSession(
      {setHeader: (_name, value) => { cookie = value.split(';')[0]; }},
      {id: 'admin-1'},
      ADMIN_PASSWORD_HASH,
    );
    findAuthCredentialByUserId.mockResolvedValue({
      userId: 'admin-1',
      passwordHash: ADMIN_PASSWORD_HASH,
      mustChangePassword: true,
    });
    const result = await login({action: 'restore-session'}, {cookie});
    const payload = result.body as {user: Record<string, unknown>};

    expect(result.statusCode).toBe(200);
    expect(findAuthUserById).toHaveBeenCalledWith('admin-1');
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('admin-1');
    expect(payload.user).toMatchObject({id: 'admin-1', role: 'INSTITUTE_ADMIN', mustChangePassword: true});
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects inactive restore sessions without reading credentials', async () => {
    let cookie = '';
    issueSession(
      {setHeader: (_name, value) => { cookie = value.split(';')[0]; }},
      {id: 'admin-1'},
      ADMIN_PASSWORD_HASH,
    );
    findAuthUserById.mockResolvedValue(adminUser({isActive: false}));
    const result = await login({action: 'restore-session'}, {cookie});

    expect(result.statusCode).toBe(401);
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('admin-1');
  });

  it.each([
    ['invalid role', adminUser({role: 'COORDINATOR'})],
    ['missing organization', adminUser({organizationId: null})],
  ])('rejects restore when the session user has %s', async (_label, user) => {
    let cookie = '';
    issueSession(
      {setHeader: (_name, value) => { cookie = value.split(';')[0]; }},
      {id: 'admin-1'},
      ADMIN_PASSWORD_HASH,
    );
    findAuthUserById.mockResolvedValue(user);
    const result = await login({action: 'restore-session'}, {cookie});

    expect(result.statusCode).toBe(401);
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('admin-1');
  });

  it('returns a controlled error for restore read failures and does not call Sheets', async () => {
    let cookie = '';
    issueSession(
      {setHeader: (_name, value) => { cookie = value.split(';')[0]; }},
      {id: 'admin-1'},
      ADMIN_PASSWORD_HASH,
    );
    findAuthUserById.mockRejectedValue(new Error('private database details'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await login({action: 'restore-session'}, {cookie});

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({success: false, error: 'Oturum doğrulanamadı.'});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never includes camelCase or snake_case credential hashes in login payloads', async () => {
    const result = await login({email: 'admin@example.test', password: 'correct-password'});

    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash/i);
    expect(JSON.stringify(result.body)).not.toMatch(/passwordHash/i);
  });
});
