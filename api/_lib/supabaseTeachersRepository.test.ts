import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, teacherQuery, userQuery} = vi.hoisted(() => ({
  client: {from: vi.fn()},
  teacherQuery: {select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), then: vi.fn()},
  userQuery: {select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn()},
}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
import {
  readActiveQuickMenuTeacherUserIds,
  readTeacherDirectory,
  readTeacherProfiles,
} from './supabaseTeachersRepository.js';

beforeEach(() => {
  vi.resetAllMocks();
  client.from.mockImplementation((table: string) => table === 'teachers' ? teacherQuery : userQuery);
  for (const query of [teacherQuery, userQuery]) {
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockReturnValue(query);
  }
});

describe('Supabase teacher READ repository', () => {
  it('tenant-filters both tables and joins only TEACHER users by teachers.user_id = users.id', async () => {
    teacherQuery.range.mockResolvedValue({
      data: [
        {id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', branch_subject_id: 'subject-1'},
        {id: 'teacher-other', organization_id: 'other-org', user_id: 'user-2', branch_subject_id: 'subject-2'},
        {id: 'teacher-unmatched', organization_id: 'org-server', user_id: 'user-missing', branch_subject_id: null},
      ],
      error: null,
    });
    userQuery.range.mockResolvedValue({
      data: [
        {id: 'user-1', organization_id: 'org-server', role: 'TEACHER', email: 'teacher@example.test', display_name: 'Teacher One', is_active: true},
        {id: 'user-2', organization_id: 'other-org', role: 'TEACHER', email: 'other@example.test', display_name: 'Other Teacher', is_active: true},
        {id: 'user-3', organization_id: 'org-server', role: 'ADMIN', email: 'admin@example.test', display_name: 'Admin', is_active: true},
      ],
      error: null,
    });

    await expect(readTeacherProfiles({organizationId: 'org-server'})).resolves.toEqual([{
      id: 'teacher-1',
      userId: 'user-1',
      branchSubjectId: 'subject-1',
      isIndependent: false,
      organizationId: 'org-server',
    }]);

    expect(client.from).toHaveBeenCalledWith('teachers');
    expect(client.from).toHaveBeenCalledWith('users');
    expect(teacherQuery.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(userQuery.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(userQuery.eq).toHaveBeenCalledWith('role', 'TEACHER');
    expect(userQuery.select).toHaveBeenCalledWith('id,organization_id,role,email,display_name,is_active');
  });

  it('returns Supabase teacher users and profiles from the same tenant-scoped directory', async () => {
    teacherQuery.range.mockResolvedValue({
      data: [{id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', branch_subject_id: 'subject-1'}],
      error: null,
    });
    userQuery.range.mockResolvedValue({
      data: [{id: 'user-1', organization_id: 'org-server', role: 'TEACHER', email: 'teacher@example.test', display_name: 'Teacher One', is_active: true}],
      error: null,
    });

    await expect(readTeacherDirectory({organizationId: 'org-server'})).resolves.toEqual({
      users: [{
        id: 'user-1',
        email: 'teacher@example.test',
        fullName: 'Teacher One',
        role: 'TEACHER',
        organizationId: 'org-server',
        createdAt: '',
        isActive: true,
      }],
      teacherProfiles: [{
        id: 'teacher-1',
        userId: 'user-1',
        branchSubjectId: 'subject-1',
        isIndependent: false,
        organizationId: 'org-server',
      }],
    });
  });

  it('preserves successful empty results and supports a teacher ID filter', async () => {
    teacherQuery.range.mockResolvedValue({data: [], error: null});
    userQuery.range.mockResolvedValue({data: [], error: null});

    await expect(readTeacherProfiles({organizationId: 'org-server'}, 'missing')).resolves.toEqual([]);

    expect(teacherQuery.eq).toHaveBeenCalledWith('id', 'missing');
  });

  it('lists only active teacher profile IDs using a strict organization filter', async () => {
    teacherQuery.then.mockImplementation((resolve: (value: unknown) => unknown) => Promise.resolve({
      data: [
        {id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', is_active: true},
        {id: 'teacher-foreign', organization_id: 'other-org', user_id: 'foreign-user', is_active: true},
        {id: 'teacher-inactive', organization_id: 'org-server', user_id: 'inactive-user', is_active: false},
      ],
      error: null,
    }).then(resolve));

    await expect(readActiveQuickMenuTeacherUserIds('org-server')).resolves.toEqual(new Set(['user-1']));
    expect(teacherQuery.select).toHaveBeenCalledWith('id,organization_id,user_id,is_active');
    expect(teacherQuery.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(teacherQuery.eq).toHaveBeenCalledWith('is_active', true);
  });

  it('rejects technical and malformed reads instead of treating them as empty', async () => {
    teacherQuery.range.mockResolvedValue({data: null, error: {message: 'private database detail'}});
    userQuery.range.mockResolvedValue({data: [], error: null});

    await expect(readTeacherProfiles({organizationId: 'org-server'})).rejects.toThrow('Teachers read failed.');

    teacherQuery.range.mockResolvedValue({data: [{id: 'incomplete'}], error: null});
    await expect(readTeacherProfiles({organizationId: 'org-server'})).rejects.toThrow('invalid teacher list');
  });
});
