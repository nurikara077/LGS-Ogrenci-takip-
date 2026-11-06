import {beforeEach, describe, expect, it, vi} from 'vitest';
import {verifyPbkdf2Password} from './authCrypto.js';

const {
  actorMock,
  credentialMock,
  createCredentialMock,
  resetCredentialMock,
  mutationState,
  tables,
  client,
} = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const tables: Record<string, Row[]> = {students: [], users: []};
  const actorMock = vi.fn();
  const credentialMock = vi.fn();
  const createCredentialMock = vi.fn();
  const resetCredentialMock = vi.fn();
  const mutationState = {failStudentUpdate: false};

  const client = {
    from: vi.fn((tableName: string) => {
      const filters: Array<[string, unknown]> = [];
      let patch: Row | undefined;
      const execute = () => {
        const rows = tables[tableName] ?? [];
        const matches = rows.filter((row) => filters.every(([column, value]) => row[column] === value));
        if (patch && tableName === 'students' && mutationState.failStudentUpdate) {
          return {data: null, error: {message: 'synthetic student write failure'}};
        }
        if (patch) matches.forEach((row) => Object.assign(row, patch));
        return {data: matches[0] ? {...matches[0]} : null, error: null};
      };
      const builder = {
        select: vi.fn(() => builder),
        update: vi.fn((values: Row) => { patch = values; return builder; }),
        eq: vi.fn((column: string, value: unknown) => { filters.push([column, value]); return builder; }),
        maybeSingle: vi.fn(async () => execute()),
        then: (resolve: (value: {data: unknown; error: unknown}) => unknown) =>
          Promise.resolve(execute()).then(resolve),
      };
      return builder;
    }),
  };
  return {actorMock, credentialMock, createCredentialMock, resetCredentialMock, mutationState, tables, client};
});

vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: actorMock}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseAuthRepository.js', () => ({
  findAuthCredentialByUserId: credentialMock,
  createAuthCredentialIfMissing: createCredentialMock,
  resetAuthCredentialIfUnchanged: resetCredentialMock,
}));

import {
  executeStudentAccountManagement,
  previewStudentAccountManagement,
} from './supabaseStudentAccountManagement.js';

beforeEach(() => {
  vi.clearAllMocks();
  mutationState.failStudentUpdate = false;
  actorMock.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
  tables.students = [{
    id: 'student-1', organization_id: 'org-1', user_id: 'student-user-1', is_active: true,
  }];
  tables.users = [{
    id: 'student-user-1', organization_id: 'org-1', email: 'student@example.test',
    display_name: 'Örnek Öğrenci', role: 'STUDENT', is_active: true,
  }];
  credentialMock.mockResolvedValue({
    userId: 'student-user-1', passwordHash: 'pbkdf2$120000$old$hash', mustChangePassword: false,
  });
  resetCredentialMock.mockImplementation(async (userId: string, _oldHash: string, _mustChange: boolean, passwordHash: string) => ({
    userId,
    passwordHash,
    mustChangePassword: true,
  }));
  createCredentialMock.mockImplementation(async (userId: string, passwordHash: string) => ({
    userId, passwordHash, mustChangePassword: true,
  }));
});

describe('student account data management', () => {
  it('scopes the preview to an active student in the admin organization', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');

    expect(preview).toMatchObject({
      operation: 'STUDENT_PASSWORD_RESET',
      organizationId: 'org-1',
      studentId: 'student-1',
      targetCount: 1,
      studentAccountEffects: {
        userId: 'student-user-1',
        fullName: 'Örnek Öğrenci',
        action: 'RESET_PASSWORD',
        requiresPasswordChange: true,
      },
    });
    expect(preview.planToken).toMatch(/^[a-f0-9]{64}$/);
    expect(credentialMock).toHaveBeenCalledWith('student-user-1');
  });

  it('resets the password to a PBKDF2 hash of 12345 and forces a password change', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');
    const result = await executeStudentAccountManagement(
      'admin-1',
      'STUDENT_PASSWORD_RESET',
      'student-1',
      'ŞİFREYİ 12345 YAP',
      preview.planToken,
    );

    expect(resetCredentialMock).toHaveBeenCalledTimes(1);
    const [userId, oldHash, mustChange, passwordHash] = resetCredentialMock.mock.calls[0];
    expect(userId).toBe('student-user-1');
    expect(oldHash).toBe('pbkdf2$120000$old$hash');
    expect(mustChange).toBe(false);
    expect(passwordHash).not.toBe('12345');
    expect(verifyPbkdf2Password('12345', passwordHash)).toBe(true);
    expect(result).toMatchObject({cleanedCount: 1, residualCount: 0});
  });

  it('creates the first login credential when the student has no credential', async () => {
    credentialMock.mockResolvedValue(null);
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');
    await executeStudentAccountManagement(
      'admin-1', 'STUDENT_PASSWORD_RESET', 'student-1', 'ŞİFREYİ 12345 YAP', preview.planToken,
    );
    expect(createCredentialMock).toHaveBeenCalledTimes(1);
    expect(verifyPbkdf2Password('12345', createCredentialMock.mock.calls[0][1])).toBe(true);
    expect(resetCredentialMock).not.toHaveBeenCalled();
  });

  it('deactivates both the login account and student profile after confirmation', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_DEACTIVATE', 'student-1');
    const result = await executeStudentAccountManagement(
      'admin-1',
      'STUDENT_DEACTIVATE',
      'student-1',
      'ÖĞRENCİYİ PASİFE AL',
      preview.planToken,
    );

    expect(tables.users[0].is_active).toBe(false);
    expect(tables.students[0].is_active).toBe(false);
    expect(result).toMatchObject({
      cleanedCount: 2,
      residualCount: 0,
      studentAccountEffects: {currentStatus: 'INACTIVE'},
    });
  });

  it('rejects foreign, inactive, stale and incorrectly confirmed operations', async () => {
    await expect(previewStudentAccountManagement('admin-1', 'STUDENT_DEACTIVATE', 'foreign-student'))
      .rejects.toMatchObject({statusCode: 404});

    tables.students[0].is_active = false;
    await expect(previewStudentAccountManagement('admin-1', 'STUDENT_DEACTIVATE', 'student-1'))
      .rejects.toMatchObject({statusCode: 409});
    tables.students[0].is_active = true;

    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');
    await expect(executeStudentAccountManagement(
      'admin-1', 'STUDENT_PASSWORD_RESET', 'student-1', 'YANLIŞ', preview.planToken,
    )).rejects.toMatchObject({statusCode: 400});
    await expect(executeStudentAccountManagement(
      'admin-1', 'STUDENT_PASSWORD_RESET', 'student-1', 'ŞİFREYİ 12345 YAP', 'stale',
    )).rejects.toMatchObject({statusCode: 409});
    expect(resetCredentialMock).not.toHaveBeenCalled();
  });

  it('rejects a reset when the credential changed after preview', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');
    credentialMock.mockResolvedValueOnce({
      userId: 'student-user-1', passwordHash: 'another-hash', mustChangePassword: false,
    });

    await expect(executeStudentAccountManagement(
      'admin-1', 'STUDENT_PASSWORD_RESET', 'student-1', 'ŞİFREYİ 12345 YAP', preview.planToken,
    )).rejects.toMatchObject({statusCode: 409});
    expect(resetCredentialMock).not.toHaveBeenCalled();
  });

  it('rejects a concurrent credential update before replacing the password', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_PASSWORD_RESET', 'student-1');
    resetCredentialMock.mockResolvedValueOnce(null);

    await expect(executeStudentAccountManagement(
      'admin-1', 'STUDENT_PASSWORD_RESET', 'student-1', 'ŞİFREYİ 12345 YAP', preview.planToken,
    )).rejects.toMatchObject({statusCode: 409});
  });

  it('keeps the student login active if profile deactivation fails', async () => {
    const preview = await previewStudentAccountManagement('admin-1', 'STUDENT_DEACTIVATE', 'student-1');
    mutationState.failStudentUpdate = true;

    await expect(executeStudentAccountManagement(
      'admin-1', 'STUDENT_DEACTIVATE', 'student-1', 'ÖĞRENCİYİ PASİFE AL', preview.planToken,
    )).rejects.toMatchObject({statusCode: 502});
    expect(tables.users[0].is_active).toBe(true);
    expect(tables.students[0].is_active).toBe(true);
  });

  it('does not query student data for an unauthorized actor', async () => {
    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(previewStudentAccountManagement('teacher-1', 'STUDENT_DEACTIVATE', 'student-1'))
      .rejects.toThrow('ADMIN role required.');
    expect(client.from).not.toHaveBeenCalled();
  });
});
