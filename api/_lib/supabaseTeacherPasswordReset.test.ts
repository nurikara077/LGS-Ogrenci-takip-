import {beforeEach, describe, expect, it, vi} from 'vitest';
import {verifyPbkdf2Password} from './authCrypto.js';

const {actorMock, credentialMock, createMock, resetMock, tables, client} = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const tables: Record<string, Row[]> = {teachers: [], users: []};
  const actorMock = vi.fn();
  const credentialMock = vi.fn();
  const createMock = vi.fn();
  const resetMock = vi.fn();
  const client = {
    from: vi.fn((tableName: string) => {
      const filters: Array<[string, unknown]> = [];
      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn((column: string, value: unknown) => { filters.push([column, value]); return builder; }),
        maybeSingle: vi.fn(async () => ({
          data: tables[tableName]?.find((row) => filters.every(([column, value]) => row[column] === value)) ?? null,
          error: null,
        })),
      };
      return builder;
    }),
  };
  return {actorMock, credentialMock, createMock, resetMock, tables, client};
});

vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: actorMock}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseAuthRepository.js', () => ({
  findAuthCredentialByUserId: credentialMock,
  createAuthCredentialIfMissing: createMock,
  resetAuthCredentialIfUnchanged: resetMock,
}));

import {executeTeacherPasswordReset, previewTeacherPasswordReset} from './supabaseTeacherPasswordReset.js';

beforeEach(() => {
  vi.clearAllMocks();
  actorMock.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
  tables.teachers = [{id: 'teacher-1', organization_id: 'org-1', user_id: 'teacher-user-1', is_active: true}];
  tables.users = [{
    id: 'teacher-user-1', organization_id: 'org-1', email: 'teacher@example.test',
    display_name: 'Örnek Öğretmen', role: 'TEACHER', is_active: true,
  }];
  credentialMock.mockResolvedValue({
    userId: 'teacher-user-1', passwordHash: 'pbkdf2$120000$old$hash', mustChangePassword: false,
  });
  resetMock.mockImplementation(async (userId: string, _oldHash: string, _flag: boolean, hash: string) => ({
    userId, passwordHash: hash, mustChangePassword: true,
  }));
  createMock.mockImplementation(async (userId: string, hash: string) => ({
    userId, passwordHash: hash, mustChangePassword: true,
  }));
});

describe('teacher password reset', () => {
  it('previews only an active teacher in the admin organization', async () => {
    const preview = await previewTeacherPasswordReset('admin-1', 'teacher-1');
    expect(preview).toMatchObject({
      operation: 'TEACHER_PASSWORD_RESET', organizationId: 'org-1', teacherId: 'teacher-1',
      targetCount: 1,
      teacherAccountEffects: {
        userId: 'teacher-user-1', fullName: 'Örnek Öğretmen', requiresPasswordChange: true,
      },
    });
    expect(preview.planToken).toMatch(/^[a-f0-9]{64}$/);
    expect(credentialMock).toHaveBeenCalledWith('teacher-user-1');
  });

  it('resets the password to a PBKDF2 hash of 12345 and requires a new password', async () => {
    const preview = await previewTeacherPasswordReset('admin-1', 'teacher-1');
    const result = await executeTeacherPasswordReset(
      'admin-1', 'teacher-1', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', preview.planToken,
    );
    expect(resetMock).toHaveBeenCalledTimes(1);
    const [userId, oldHash, flag, newHash] = resetMock.mock.calls[0];
    expect([userId, oldHash, flag]).toEqual(['teacher-user-1', 'pbkdf2$120000$old$hash', false]);
    expect(newHash).not.toBe('12345');
    expect(verifyPbkdf2Password('12345', newHash)).toBe(true);
    expect(result).toMatchObject({cleanedCount: 1, residualCount: 0});
  });

  it('creates a first login credential when the teacher has no credential', async () => {
    credentialMock.mockResolvedValue(null);
    const preview = await previewTeacherPasswordReset('admin-1', 'teacher-1');
    await executeTeacherPasswordReset(
      'admin-1', 'teacher-1', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', preview.planToken,
    );
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(verifyPbkdf2Password('12345', createMock.mock.calls[0][1])).toBe(true);
    expect(resetMock).not.toHaveBeenCalled();
  });

  it('rejects another organization, inactive account, wrong confirmation and stale preview', async () => {
    await expect(previewTeacherPasswordReset('admin-1', 'foreign')).rejects.toMatchObject({statusCode: 404});
    tables.teachers[0].is_active = false;
    await expect(previewTeacherPasswordReset('admin-1', 'teacher-1')).rejects.toMatchObject({statusCode: 409});
    tables.teachers[0].is_active = true;
    const preview = await previewTeacherPasswordReset('admin-1', 'teacher-1');
    await expect(executeTeacherPasswordReset('admin-1', 'teacher-1', 'YANLIŞ', preview.planToken))
      .rejects.toMatchObject({statusCode: 400});
    await expect(executeTeacherPasswordReset(
      'admin-1', 'teacher-1', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', 'stale',
    )).rejects.toMatchObject({statusCode: 409});
    expect(resetMock).not.toHaveBeenCalled();
  });

  it('rejects a changed credential, including a concurrent reset', async () => {
    const preview = await previewTeacherPasswordReset('admin-1', 'teacher-1');
    credentialMock.mockResolvedValueOnce({
      userId: 'teacher-user-1', passwordHash: 'changed', mustChangePassword: false,
    });
    await expect(executeTeacherPasswordReset(
      'admin-1', 'teacher-1', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', preview.planToken,
    )).rejects.toMatchObject({statusCode: 409});
    resetMock.mockResolvedValueOnce(null);
    await expect(executeTeacherPasswordReset(
      'admin-1', 'teacher-1', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', preview.planToken,
    )).rejects.toMatchObject({statusCode: 409});
  });

  it('does not query teacher data for an unauthorized actor', async () => {
    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(previewTeacherPasswordReset('teacher-user-1', 'teacher-1'))
      .rejects.toThrow('ADMIN role required.');
    expect(client.from).not.toHaveBeenCalled();
  });
});
