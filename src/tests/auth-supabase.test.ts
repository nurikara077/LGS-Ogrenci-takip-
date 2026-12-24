import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {issueSession, sessionUserId} from '../../api/_lib/session';
import {hashPbkdf2Password, issueInitialCredential, verifyPbkdf2Password} from '../../api/_lib/authCrypto';
import {SupabaseAuthRepositoryError} from '../../api/_lib/supabaseAuthRepository.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';

const {
  createSupabaseStudent,
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  findMustChangePasswordByUserId,
  listAuthUsersByOrganization,
  updateForcedChangeAuthCredentialByUserId,
  updateAuthCredentialByUserId,
  activeSessions,
  createAuthSession,
  isAuthSessionActive,
  revokeAuthSession,
} = vi.hoisted(() => ({
  createSupabaseStudent: vi.fn(),
  createAuthUserWithCredential: vi.fn(),
  findAuthCredentialByUserId: vi.fn(),
  findAuthUserByEmail: vi.fn(),
  findAuthUserById: vi.fn(),
  findMustChangePasswordByUserId: vi.fn(),
  listAuthUsersByOrganization: vi.fn(),
  updateForcedChangeAuthCredentialByUserId: vi.fn(),
  updateAuthCredentialByUserId: vi.fn(),
  activeSessions: new Map<string, {userId: string; expiresAt: string; revoked: boolean}>(),
  createAuthSession: vi.fn(async ({sessionId, userId, expiresAt}: {
    sessionId: string;
    userId: string;
    expiresAt: string;
  }) => {
    activeSessions.set(sessionId, {userId, expiresAt, revoked: false});
  }),
  isAuthSessionActive: vi.fn(async (sessionId: string, userId: string) => {
    const saved = activeSessions.get(sessionId);
    return Boolean(
      saved
      && !saved.revoked
      && saved.userId === userId
      && Date.parse(saved.expiresAt) > Date.now(),
    );
  }),
  revokeAuthSession: vi.fn(async (sessionId: string, userId: string) => {
    const saved = activeSessions.get(sessionId);
    if (saved?.userId === userId) saved.revoked = true;
  }),
}));

vi.mock('../../api/_lib/supabaseAuthRepository.js', () => ({
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  findMustChangePasswordByUserId,
  listAuthUsersByOrganization,
  SupabaseAuthRepositoryError: class SupabaseAuthRepositoryError extends Error {},
  updateForcedChangeAuthCredentialByUserId,
  updateAuthCredentialByUserId,
}));

vi.mock('../../api/_lib/supabaseAuthSessionsRepository.js', () => ({
  createAuthSession,
  isAuthSessionActive,
  revokeAuthSession,
}));

vi.mock('../../api/_lib/supabaseStudentsRepository.js', () => ({
  createSupabaseStudent,
  StudentCreationRequestError: class StudentCreationRequestError extends Error {
    statusCode = 400;
  },
}));

import authHandler from '../../api/auth';

type ResponseMock = {
  statusCode?: number;
  body?: unknown;
  cookie?: string;
  status: (code: number) => ResponseMock;
  json: (body: unknown) => ResponseMock;
  setHeader: (name: string, value: string) => void;
};

function response(): ResponseMock {
  const result: ResponseMock = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(_name, value) { this.cookie = value; },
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

async function sessionCookie(userId: string): Promise<string> {
  let cookie = '';
  await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: userId});
  return cookie;
}

async function authenticatedRequest(body: Record<string, unknown>, userId = 'admin-1') {
  const result = response();
  const cookie = await sessionCookie(userId);
  await authHandler({method: 'POST', body, headers: {cookie}}, result);
  return result;
}

function requestWithSessionCookie(body: Record<string, unknown>, cookie: string) {
  const result = response();
  return authHandler({method: 'POST', body, headers: {cookie}}, result).then(() => result);
}

beforeEach(() => {
  vi.clearAllMocks();
  activeSessions.clear();
  vi.stubEnv('AUTH_SESSION_SECRET', 'auth-test-secret');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', 'admin@example.test');
  vi.stubEnv('ADMIN_PASSWORD_HASH', '');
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
    initialPassword: issueInitialCredential().initialPassword,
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
  });
  findAuthCredentialByUserId.mockResolvedValue({
    userId: 'admin-1',
    passwordHash: hashPbkdf2Password('correct-password'),
    mustChangePassword: false,
  });
  findMustChangePasswordByUserId.mockResolvedValue(false);
  updateAuthCredentialByUserId.mockImplementation(async (userId: string, updates: Record<string, unknown>) => ({
    userId,
    passwordHash: updates.passwordHash,
    mustChangePassword: updates.mustChangePassword,
  }));
  updateForcedChangeAuthCredentialByUserId.mockImplementation(async (userId: string, passwordHash: string) => ({
    userId,
    passwordHash,
    mustChangePassword: false,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('/api/auth Supabase user writes', () => {
  it('routes create-student through the authenticated server flow and keeps the initial password separate from the profile', async () => {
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
      initialPassword: expect.stringMatching(/^[A-Za-z0-9_-]{24}$/),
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
    const issued = (result.body as {initialPassword: string}).initialPassword;
    expect(verifyPbkdf2Password(issued, createAuthUserWithCredential.mock.calls[0][1])).toBe(true);
    expect(result.body).not.toHaveProperty('user.initialPassword');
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

  it('issues independent credentials and never returns one for an existing teacher', async () => {
    const first = issueInitialCredential();
    const second = issueInitialCredential();
    expect(first.initialPassword === second.initialPassword).toBe(false);
    expect(verifyPbkdf2Password(first.initialPassword, second.passwordHash)).toBe(false);
    findAuthUserById.mockResolvedValue({...adminUser(), organizationId: 'kurum-1'});
    findAuthUserByEmail.mockResolvedValue({
      id: 'teacher-1', displayName: 'Teacher', email: 'teacher@example.test',
      organizationId: 'kurum-1', role: 'TEACHER', isActive: true,
    });
    const result = await authenticatedRequest({action: 'create-user', role: 'TEACHER', fullName: 'Teacher'});
    expect(result.body).toMatchObject({created: false, recovery: true});
    expect(result.body).not.toHaveProperty('initialPassword');
    expect(createAuthUserWithCredential).not.toHaveBeenCalled();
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
    expect(updateAuthCredentialByUserId).toHaveBeenCalledWith('admin-1', expect.objectContaining({
      passwordHash: expect.stringMatching(/^pbkdf2\$120000\$/),
      mustChangePassword: false,
    }));
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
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
    updateForcedChangeAuthCredentialByUserId.mockImplementation(async (userId: string, passwordHash: string) => {
      storedCredential = {
        userId,
        passwordHash,
        mustChangePassword: false,
      };
      return storedCredential;
    });

    const initialLogin = await login({email: teacher.email, password: temporaryPassword});
    expect(initialLogin.statusCode).toBe(200);
    expect(initialLogin.body).toMatchObject({user: {id: teacher.id, mustChangePassword: true}});
    const cookie = initialLogin.cookie?.split(';')[0];
    expect(cookie).toBeTruthy();

    const originalHash = storedCredential.passwordHash;
    for (const currentPassword of [undefined, '', 'incorrect']) {
      const denied = await requestWithSessionCookie({action:'change-password', currentPassword, newPassword}, cookie!);
      expect(denied.statusCode).toBe(401);
      expect(storedCredential).toMatchObject({passwordHash:originalHash, mustChangePassword:true});
      expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
      expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
    }
    const changed = await requestWithSessionCookie({
      action: 'change-password',
      currentPassword: temporaryPassword,
      newPassword,
    }, cookie!);

    expect(changed.statusCode).toBe(200);
    expect(changed.body).toMatchObject({success: true, user: {id: teacher.id, mustChangePassword: false}});
    expect(updateForcedChangeAuthCredentialByUserId).toHaveBeenCalledWith(
      teacher.id,
      expect.stringMatching(/^pbkdf2\$120000\$/),
      originalHash,
    );
    expect(verifyPbkdf2Password(temporaryPassword, storedCredential.passwordHash)).toBe(false);
    expect(verifyPbkdf2Password(newPassword, storedCredential.passwordHash)).toBe(true);

    const oldLogin = await login({email: teacher.email, password: temporaryPassword});
    expect(oldLogin.statusCode).toBe(401);
    const newLogin = await login({email: teacher.email, password: newPassword});
    expect(newLogin.statusCode).toBe(200);
    expect(newLogin.body).toMatchObject({user: {id: teacher.id, mustChangePassword: false}});
  });

  it.each(['ADMIN','TEACHER','STUDENT'])('disables the retired password even for a matching %s account',async role=>{
    const password='12345';
    const user=adminUser({role});
    const passwordHash=hashPbkdf2Password(password);
    findAuthUserByEmail.mockResolvedValue(user);
    findAuthCredentialByUserId.mockResolvedValue({userId:user.id,passwordHash,mustChangePassword:false});
    vi.stubEnv('ADMIN_PASSWORD_HASH',passwordHash);
    const denied=await login({email:user.email,password,rememberMe:true});
    expect(denied.statusCode).toBe(401);
    expect(denied.cookie).toBeUndefined();
    expect(denied.body).toEqual({success:false,error:'Geçersiz e-posta adresi veya parola.'});
    const change=await authenticatedRequest({action:'change-password',currentPassword:password,newPassword:crypto.randomUUID()});
    expect(change.statusCode).toBe(401);
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
  });

  it.each(['TEACHER','STUDENT'])('allows %s recovery with a unique temporary password and keeps the new password',async role=>{
    const user=adminUser({role});
    const issued=issueInitialCredential();
    const credential={userId:user.id,passwordHash:issued.passwordHash,mustChangePassword:true};
    findAuthUserByEmail.mockResolvedValue(user);
    findAuthUserById.mockResolvedValue(user);
    findAuthCredentialByUserId.mockResolvedValue(credential);
    const initial=await login({email:user.email,password:issued.initialPassword});
    expect(initial.body).toMatchObject({success:true,user:{mustChangePassword:true}});
    const personal=crypto.randomUUID();
    const changed=await login({action:'change-password',currentPassword:issued.initialPassword,newPassword:personal},{cookie:initial.cookie!.split(';')[0]});
    expect(changed.statusCode).toBe(200);
    const [,hash,previous]=updateForcedChangeAuthCredentialByUserId.mock.calls[0];
    expect(previous===issued.passwordHash).toBe(true);
    findAuthCredentialByUserId.mockResolvedValue({...credential,passwordHash:hash,mustChangePassword:false});
    expect((await login({email:user.email,password:issued.initialPassword})).statusCode).toBe(401);
    expect((await login({email:user.email,password:personal})).body).toMatchObject({success:true,user:{mustChangePassword:false}});
  });

  it('does not let a forced-change session keep the temporary password', async () => {
    const student = teacherUser({id: 'student-1', role: 'STUDENT'});
    findAuthUserById.mockResolvedValue(student);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: student.id,
      passwordHash: hashPbkdf2Password('12345'),
      mustChangePassword: true,
    });

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: '12345',
      newPassword: '12345',
    }, student.id);

    expect(result.statusCode).toBe(400);
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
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
    updateForcedChangeAuthCredentialByUserId.mockImplementation(async (userId: string, passwordHash: string) => {
      if (userId !== teacher.id || !storedCredential.mustChangePassword) return null;
      storedCredential = {userId, passwordHash, mustChangePassword: false};
      return storedCredential;
    });
    const cookie = await sessionCookie(teacher.id);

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
    expect(updateForcedChangeAuthCredentialByUserId).toHaveBeenCalledTimes(2);
  });

  it('fails closed when a forced password change no longer matches the credential state', async () => {
    const teacher = teacherUser();
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash: hashPbkdf2Password('temporary-password'),
      mustChangePassword: true,
    });
    updateForcedChangeAuthCredentialByUserId.mockResolvedValue(null);

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'temporary-password',
      newPassword: 'selected-new-password',
    }, teacher.id);

    expect(result.statusCode).toBe(409);
    expect(result.body).toEqual({success: false, error: 'Password change is no longer available.'});
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
  });

  it('returns a generic error when a forced password change fails internally', async () => {
    const teacher = teacherUser();
    findAuthUserById.mockResolvedValue(teacher);
    findAuthCredentialByUserId.mockResolvedValue({
      userId: teacher.id,
      passwordHash: hashPbkdf2Password('temporary-password'),
      mustChangePassword: true,
    });
    updateForcedChangeAuthCredentialByUserId.mockRejectedValue(new Error('private internal diagnostic'));

    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'temporary-password',
      newPassword: 'selected-new-password',
    }, teacher.id);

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
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
  });

  it('rejects a wrong current password without updating credentials', async () => {
    const result = await authenticatedRequest({
      action: 'change-password',
      currentPassword: 'wrong-password',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(401);
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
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
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
  });

  it('does not allow a session user to target another account by email', async () => {
    const result = await authenticatedRequest({
      action: 'change-password',
      email: 'teacher@example.test',
      newPassword: 'new-correct-password',
    });

    expect(result.statusCode).toBe(403);
    expect(updateAuthCredentialByUserId).not.toHaveBeenCalled();
    expect(updateForcedChangeAuthCredentialByUserId).not.toHaveBeenCalled();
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
    if (rememberMe === true) expect(result.cookie).toContain('Max-Age=2592000');
    else expect(result.cookie).not.toContain('Max-Age=');
    await expect(sessionUserId({headers: {cookie: result.cookie?.split(';')[0]}})).resolves.toBe('admin-1');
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
    await expect(sessionUserId({headers: {cookie: result.cookie?.split(';')[0]}})).resolves.toBe('admin-1');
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

  it('maps the persisted INSTITUTE_ADMIN role to the same frontend ADMIN role', async () => {
    findAuthUserByEmail.mockResolvedValue(adminUser({role: 'INSTITUTE_ADMIN'}));
    const result = await login({email: 'admin@example.test', password: 'correct-password'});

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({user: {role: 'INSTITUTE_ADMIN'}});
  });

  it('requires Supabase identity and the stored password in development for the default admin email', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_EMAIL', '');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    const email = 'nuri.kara@tarhankoleji.k12.tr';
    findAuthUserByEmail.mockResolvedValue(adminUser({
      id: 'supabase-nuri-id',
      email,
      role: 'ADMIN',
    }));
    findAuthCredentialByUserId.mockResolvedValue({
      userId: 'supabase-nuri-id',
      passwordHash: hashPbkdf2Password('database-password'),
      mustChangePassword: false,
    });

    const wrongPassword = await login({email, password: 'not-the-database-password'});
    expect(wrongPassword.statusCode).toBe(401);
    expect(findAuthUserByEmail).toHaveBeenCalledWith(email);
    expect(findAuthCredentialByUserId).toHaveBeenCalledWith('supabase-nuri-id');

    const correctPassword = await login({email, password: 'database-password'});
    expect(correctPassword.statusCode).toBe(200);
    expect(correctPassword.body).toMatchObject({
      success: true,
      user: {id: 'supabase-nuri-id', role: 'INSTITUTE_ADMIN'},
    });
  });

  it('does not grant the default demo administrator in development when no Supabase user exists', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_EMAIL', '');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    findAuthUserByEmail.mockResolvedValue(null);

    const result = await login({email: 'nuri.kara@tarhankoleji.k12.tr', password: ''});

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
    expect(findAuthUserByEmail).toHaveBeenCalledWith('nuri.kara@tarhankoleji.k12.tr');
    expect(findAuthCredentialByUserId).not.toHaveBeenCalled();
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
    await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: 'admin-1'});
    findMustChangePasswordByUserId.mockResolvedValue(true);
    const result = await login({action: 'restore-session'}, {cookie});
    const payload = result.body as {user: Record<string, unknown>};

    expect(result.statusCode).toBe(200);
    expect(findAuthUserById).toHaveBeenCalledWith('admin-1');
    expect(findMustChangePasswordByUserId).toHaveBeenCalledWith('admin-1');
    expect(payload.user).toMatchObject({id: 'admin-1', role: 'INSTITUTE_ADMIN', mustChangePassword: true});
    expect((result.body as {examResultsEnabled?: boolean}).examResultsEnabled).toBe(false);
    expect(JSON.stringify(result.body)).not.toMatch(/password_?hash/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('includes the staging-scoped exam flag in login and session restoration responses', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', 'fzzjcwphfrzzrxdqkyvr');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-staging-key');
    vi.stubEnv('SUPABASE_URL', 'https://fzzjcwphfrzzrxdqkyvr.supabase.co');

    const loginResult = await login({email: 'admin@example.test', password: 'correct-password'});
    expect(loginResult.statusCode).toBe(200);
    expect(loginResult.body).toMatchObject({examResultsEnabled: true});

    const cookie = loginResult.cookie!.split(';')[0];
    const restoreResult = await login({action: 'restore-session'}, {cookie});
    expect(restoreResult.statusCode).toBe(200);
    expect(restoreResult.body).toMatchObject({
      examResultsEnabled: true,
      user: {id: 'admin-1', role: 'INSTITUTE_ADMIN'},
    });
    const logoutResult = await login({action: 'logout'}, {cookie});
    expect(logoutResult.statusCode).toBe(200);
    const replayedSession = await login({action: 'restore-session'}, {cookie});
    expect(replayedSession.statusCode).toBe(401);
    expect(isAuthSessionActive).toHaveBeenCalledWith(
      expect.any(String),
      'admin-1',
    );
    expect(revokeAuthSession).toHaveBeenCalledWith(
      expect.any(String),
      'admin-1',
    );
  });

  it.each([
    ['ADMIN', 'INSTITUTE_ADMIN'],
    ['TEACHER', 'TEACHER'],
    ['STUDENT', 'STUDENT'],
  ])('preserves %s login and remembered session without directory access', async (role, expectedRole) => {
    const user = adminUser({role, id: role + '-test', email: role.toLowerCase() + '@example.test'});
    const {initialPassword, passwordHash} = issueInitialCredential();
    findAuthUserByEmail.mockResolvedValue(user);
    findAuthUserById.mockResolvedValue(user);
    findAuthCredentialByUserId.mockResolvedValue({userId: user.id, passwordHash, mustChangePassword: false});
    const signedIn = await login({email: user.email, password: initialPassword, rememberMe: true});
    expect(signedIn.statusCode).toBe(200);
    const cookie = signedIn.cookie!.split(';')[0];
    const denied = await login({action: 'quick-menu-directory'}, {cookie});
    expect(denied.statusCode).toBe(403);
    expect(denied.body).not.toHaveProperty('data');
    expect(listAuthUsersByOrganization).not.toHaveBeenCalled();
    const restored = await login({action: 'restore-session'}, {cookie});
    expect(restored.body).toMatchObject({success: true, user: {id: user.id, role: expectedRole}});
    expect((await login({action: 'logout'}, {cookie})).statusCode).toBe(200);
  });

  it('keeps ADMIN and TEACHER sessions isolated across logout, re-login, and session restoration', async () => {
    const admin = adminUser({organizationId: 'admin-org'});
    const teacher = teacherUser({organizationId: 'teacher-org'});
    const credentials = new Map([
      [admin.id, {userId: admin.id, passwordHash: hashPbkdf2Password('admin-test-password'), mustChangePassword: false}],
      [teacher.id, {userId: teacher.id, passwordHash: hashPbkdf2Password('teacher-test-password'), mustChangePassword: false}],
    ]);
    findAuthUserByEmail.mockImplementation(async email =>
      email === admin.email ? admin : email === teacher.email ? teacher : null);
    findAuthCredentialByUserId.mockImplementation(async userId => credentials.get(userId) ?? null);
    findAuthUserById.mockImplementation(async userId =>
      userId === admin.id ? admin : userId === teacher.id ? teacher : null);
    findMustChangePasswordByUserId.mockResolvedValue(false);

    const adminLogin = await login({email: admin.email, password: 'admin-test-password'});
    const adminCookie = adminLogin.cookie!.split(';')[0];
    expect(adminLogin.statusCode).toBe(200);
    expect(adminLogin.body).toMatchObject({user: {id: admin.id, role: 'INSTITUTE_ADMIN'}});

    const adminRestore = await login({action: 'restore-session', id: teacher.id}, {cookie: adminCookie});
    expect(adminRestore.statusCode).toBe(200);
    expect(adminRestore.body).toMatchObject({user: {id: admin.id, role: 'INSTITUTE_ADMIN'}});

    const logout = await login({action: 'logout'}, {cookie: adminCookie});
    const clearedCookie = logout.cookie!.split(';')[0];
    expect(logout.statusCode).toBe(200);
    expect(clearedCookie).toBe('ogrenci_takip_session=');
    expect(logout.cookie).toContain('Max-Age=0');
    await expect(sessionUserId({headers: {cookie: clearedCookie}})).resolves.toBeUndefined();

    const invalidRestore = await login({action: 'restore-session'}, {cookie: clearedCookie});
    expect(invalidRestore.statusCode).toBe(401);
    const replayedSession = await login({action: 'restore-session'}, {cookie: adminCookie});
    expect(replayedSession.statusCode).toBe(401);

    const teacherLogin = await login({email: teacher.email, password: 'teacher-test-password'});
    const teacherCookie = teacherLogin.cookie!.split(';')[0];
    expect(teacherLogin.statusCode).toBe(200);
    expect(teacherLogin.body).toMatchObject({user: {id: teacher.id, role: 'TEACHER'}});

    const teacherRestore = await login({action: 'restore-session', id: admin.id}, {cookie: teacherCookie});
    expect(teacherRestore.statusCode).toBe(200);
    expect(teacherRestore.body).toMatchObject({user: {id: teacher.id, role: 'TEACHER'}});
    expect(findAuthUserById.mock.calls.map(([userId]) => userId)).toEqual([admin.id, teacher.id]);
  });

  it('rejects an invalid session cookie without resolving a user', async () => {
    const result = await login(
      {action: 'restore-session'},
      {cookie: 'ogrenci_takip_session=invalid-session'},
    );

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Oturum süresi dolmuş.'});
    expect(findAuthUserById).not.toHaveBeenCalled();
  });

  it('rejects inactive restore sessions without reading credentials', async () => {
    let cookie = '';
    await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: 'admin-1'});
    findAuthUserById.mockResolvedValue(adminUser({isActive: false}));
    const result = await login({action: 'restore-session'}, {cookie});

    expect(result.statusCode).toBe(401);
    expect(findMustChangePasswordByUserId).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid role', adminUser({role: 'COORDINATOR'})],
    ['missing organization', adminUser({organizationId: null})],
  ])('rejects restore when the session user has %s', async (_label, user) => {
    let cookie = '';
    await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: 'admin-1'});
    findAuthUserById.mockResolvedValue(user);
    const result = await login({action: 'restore-session'}, {cookie});

    expect(result.statusCode).toBe(401);
    expect(findMustChangePasswordByUserId).not.toHaveBeenCalled();
  });

  it('returns a controlled error for restore read failures and does not call Sheets', async () => {
    let cookie = '';
    await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: 'admin-1'});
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
