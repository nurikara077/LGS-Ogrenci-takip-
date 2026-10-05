import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  listAuthUsersByOrganization,
  listMustChangePasswordByUserIds,
  readActiveQuickMenuTeacherUserIds,
  readQuickMenuStudentDirectory,
} = vi.hoisted(() => ({
  listAuthUsersByOrganization: vi.fn(),
  listMustChangePasswordByUserIds: vi.fn(),
  readActiveQuickMenuTeacherUserIds: vi.fn(),
  readQuickMenuStudentDirectory: vi.fn(),
}));

vi.mock('./_lib/supabaseAuthRepository.js', () => ({
  createAuthUserWithCredential: vi.fn(),
  findAuthCredentialByUserId: vi.fn(),
  findAuthUserByEmail: vi.fn(),
  findAuthUserById: vi.fn(),
  findMustChangePasswordByUserId: vi.fn(),
  listAuthUsersByOrganization,
  listMustChangePasswordByUserIds,
  SupabaseAuthRepositoryError: class extends Error {},
  updateForcedChangeAuthCredentialByUserId: vi.fn(),
  updateAuthCredentialByUserId: vi.fn(),
}));
vi.mock('./_lib/supabaseTeachersRepository.js', () => ({readActiveQuickMenuTeacherUserIds}));
vi.mock('./_lib/supabaseStudentsRepository.js', () => ({
  createSupabaseStudent: vi.fn(),
  readQuickMenuStudentDirectory,
  StudentCreationRequestError: class extends Error {},
}));
vi.mock('./_lib/supabaseActor.js', () => ({
  SupabaseActorAuthenticationError: class extends Error {},
}));

import handler from './auth.js';

function createResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
  };
}

const directoryUsers = [
  {
    id: 'teacher-1', organizationId: 'kurum-1', email: 'teacher@example.test',
    displayName: 'Teacher', role: 'TEACHER', isActive: true,
    passwordHash: 'must-not-leak', passwordSalt: 'must-not-leak',
  },
  {
    id: 'student-1', organizationId: 'kurum-1', email: 'student@example.test',
    displayName: 'Student', role: 'STUDENT', isActive: true,
    password_hash: 'must-not-leak', password_salt: 'must-not-leak',
    auth_credentials: {passwordHash: 'must-not-leak', token: 'must-not-leak'},
  },
  {
    id: 'foreign-user', organizationId: 'org-2', email: 'foreign@example.test',
    displayName: 'Foreign', role: 'TEACHER', isActive: true,
  },
  {
    id: 'inactive-user', organizationId: 'kurum-1', email: 'inactive@example.test',
    displayName: 'Inactive', role: 'TEACHER', isActive: false,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  listAuthUsersByOrganization.mockResolvedValue(directoryUsers);
  readActiveQuickMenuTeacherUserIds.mockResolvedValue(new Set(['teacher-1', 'foreign-user']));
  readQuickMenuStudentDirectory.mockResolvedValue({
    studentProfiles: [{id: 'profile-1', userId: 'student-1', classId: 'class-1', studentNumber: '8'}],
    classes: [{id: 'class-1', name: '8-A'}],
  });
  listMustChangePasswordByUserIds.mockResolvedValue(new Map([
    ['teacher-1', true],
    ['student-1', true],
  ]));
});

describe('pre-auth Quick Menu auth action', () => {
  it('starts teacher lookup without waiting for the account directory', async () => {
    let releaseUsers!: (users: typeof directoryUsers) => void;
    listAuthUsersByOrganization.mockImplementationOnce(() => new Promise(resolve => { releaseUsers = resolve; }));
    const res = createResponse();
    const pending = handler({method: 'POST', body: {action: 'quick-menu-directory'}}, res);
    try {
      await vi.waitFor(() => expect(readActiveQuickMenuTeacherUserIds).toHaveBeenCalledWith('kurum-1'));
    } finally {
      releaseUsers(directoryUsers);
      await pending;
    }
    expect(res.statusCode).toBe(200);
  });

  it('returns only active, eligible tenant accounts using an explicit safe DTO', async () => {
    const res = createResponse();
    await handler({
      method: 'POST',
      body: {action: 'quick-menu-directory', organizationId: 'org-2'},
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(listAuthUsersByOrganization).toHaveBeenCalledWith('kurum-1');
    expect(readActiveQuickMenuTeacherUserIds).toHaveBeenCalledWith('kurum-1');
    expect(readQuickMenuStudentDirectory).toHaveBeenCalledWith('kurum-1', new Set(['student-1']));
    expect(res.body).toMatchObject({
      success: true,
      data: {
        teachers: [{
          id: 'teacher-1', email: 'teacher@example.test', fullName: 'Teacher',
          role: 'TEACHER', isActive: true, mustChangePassword: true,
        }],
        students: [{
          id: 'student-1', email: 'student@example.test', fullName: 'Student',
          role: 'STUDENT', isActive: true, mustChangePassword: true,
        }],
        studentProfiles: [{id: 'profile-1', userId: 'student-1', classId: 'class-1', studentNumber: '8'}],
        classes: [{id: 'class-1', name: '8-A'}],
      },
    });
    const forbiddenKeys = new Set([
      'password', 'passwordhash', 'password_hash', 'passwordsalt', 'password_salt',
      'auth_credentials', 'authcredentials', 'credential', 'credentials',
      'token', 'tokens', 'accesstoken', 'refreshtoken', 'apitoken',
      'secret', 'sessionsecret', 'resetsecret', 'resettoken',
    ]);
    const responseKeys: string[] = [];
    const visitKeys = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        value.forEach(visitKeys);
        return;
      }
      for (const [key, nested] of Object.entries(value)) {
        responseKeys.push(key.toLowerCase());
        visitKeys(nested);
      }
    };
    visitKeys(res.body);
    expect(responseKeys.filter((key) => forbiddenKeys.has(key))).toEqual([]);
  });

  it('fails closed and does not return an empty success when a source read fails', async () => {
    listAuthUsersByOrganization.mockRejectedValue(new Error('private database details'));
    const res = createResponse();
    await handler({method: 'POST', body: {action: 'quick-menu-directory'}}, res);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({
      success: false,
      error: 'Giriş kullanıcı listesi şu anda alınamıyor.',
    });
  });
});
