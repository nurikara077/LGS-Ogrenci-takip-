import {describe, expect, it, vi} from 'vitest';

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

describe('retired account directory', () => {
  it.each([false, true])('rejects the directory before any lookup (JSON string = %s)', async encoded => {
    const body = {action: 'quick-menu-directory', organizationId: 'org-2'};
    const res = createResponse();
    await handler({method: 'POST', body: encoded ? JSON.stringify(body) : body}, res);
    expect(res.statusCode).toBe(403);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body).toEqual({success: false, error: 'Hesap listesi erişime kapalı.'});
    for (const read of [listAuthUsersByOrganization, listMustChangePasswordByUserIds,
      readActiveQuickMenuTeacherUserIds, readQuickMenuStudentDirectory]) {
      expect(read).not.toHaveBeenCalled();
    }
  });
});
