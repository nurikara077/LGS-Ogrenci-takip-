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
  createAuthCredential: vi.fn(),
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
  it('blocks anonymous account-directory access without querying account data', async () => {
    const res = createResponse();
    await handler({method: 'POST', body: {action: 'quick-menu-directory'}}, res);
    expect(res.statusCode).toBe(410);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(listAuthUsersByOrganization).not.toHaveBeenCalled();
    expect(readActiveQuickMenuTeacherUserIds).not.toHaveBeenCalled();
    expect(readQuickMenuStudentDirectory).not.toHaveBeenCalled();
    expect(listMustChangePasswordByUserIds).not.toHaveBeenCalled();
  });

  it('records a bounded security event for blocked directory access', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = createResponse();
    await handler({
      method: 'POST',
      body: {action: 'quick-menu-directory', organizationId: 'org-2'},
    }, res);

    expect(res.statusCode).toBe(410);
    expect(warning).toHaveBeenCalledWith('PREAUTH_QUICK_MENU_DIRECTORY_BLOCKED');
    warning.mockRestore();
  });
});
