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
        {id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', branch_subject_id: 'subject-1', is_active: true},
        {id: 'teacher-other', organization_id: 'other-org', user_id: 'user-2', branch_subject_id: 'subject-2', is_active: true},
        {id: 'teacher-unmatched', organization_id: 'org-server', user_id: 'user-missing', branch_subject_id: null, is_active: true},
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
      data: [{id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', branch_subject_id: 'subject-1', is_active: true}],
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

  it('keeps users and teacherProfiles as one active directory excluding archived and profile-less teachers', async () => {
    const teacherRow = (id: string, userId: string, isActive: boolean) => ({
      id, organization_id: 'org-server', user_id: userId, branch_subject_id: 'subject-1', is_active: isActive,
    });
    const userRow = (id: string, isActive: boolean, role = 'TEACHER') => ({
      id, organization_id: 'org-server', role, email: `${id}@example.test`, display_name: id, is_active: isActive,
    });
    teacherQuery.range.mockResolvedValue({
      data: [
        teacherRow('teacher-active', 'user-active', true),
        teacherRow('teacher-archived', 'user-archived', false),
        teacherRow('teacher-profile-only', 'user-inactive-account', true),
        teacherRow('teacher-half-archived', 'user-half-active', false),
      ],
      error: null,
    });
    userQuery.range.mockResolvedValue({
      data: [
        userRow('user-active', true),
        userRow('user-archived', false),
        userRow('user-no-profile', true),
        userRow('user-inactive-account', false),
        userRow('user-half-active', true),
        userRow('user-admin', true, 'ADMIN'),
      ],
      error: null,
    });

    const directory = await readTeacherDirectory({organizationId: 'org-server'});

    expect(directory.teacherProfiles.map((profile) => profile.id)).toEqual(['teacher-active']);
    expect(directory.users.map((user) => user.id)).toEqual(['user-active']);
    expect(directory.users.every((user) => user.role === 'TEACHER' && user.isActive === true)).toBe(true);
    expect(new Set(directory.users.map((user) => user.id)))
      .toEqual(new Set(directory.teacherProfiles.map((profile) => profile.userId)));
    await expect(readTeacherProfiles({organizationId: 'org-server'})).resolves.toEqual(directory.teacherProfiles);
  });

  it('returns only the filtered teacher user when a teacher ID filter is used', async () => {
    teacherQuery.range.mockResolvedValue({
      data: [{id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', branch_subject_id: 'subject-1', is_active: true}],
      error: null,
    });
    userQuery.range.mockResolvedValue({
      data: [
        {id: 'user-1', organization_id: 'org-server', role: 'TEACHER', email: 'one@example.test', display_name: 'One', is_active: true},
        {id: 'user-2', organization_id: 'org-server', role: 'TEACHER', email: 'two@example.test', display_name: 'Two', is_active: true},
      ],
      error: null,
    });

    const directory = await readTeacherDirectory({organizationId: 'org-server'}, 'teacher-1');

    expect(directory.users.map((user) => user.id)).toEqual(['user-1']);
    expect(directory.teacherProfiles.map((profile) => profile.userId)).toEqual(['user-1']);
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

  it('retries one transient PostgREST JWT claims failure for the Quick Menu read', async () => {
    teacherQuery.then
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => Promise.resolve({
        data: null,
        error: {code: 'PGRST303', message: 'private database detail'},
      }).then(resolve))
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => Promise.resolve({
        data: [{id: 'teacher-1', organization_id: 'org-server', user_id: 'user-1', is_active: true}],
        error: null,
      }).then(resolve));

    await expect(readActiveQuickMenuTeacherUserIds('org-server')).resolves.toEqual(new Set(['user-1']));
    expect(client.from).toHaveBeenCalledTimes(2);
  });

  it('does not retry unrelated Quick Menu read failures', async () => {
    teacherQuery.then.mockImplementation((resolve: (value: unknown) => unknown) => Promise.resolve({
      data: null,
      error: {code: '42501', message: 'private database detail'},
    }).then(resolve));

    await expect(readActiveQuickMenuTeacherUserIds('org-server'))
      .rejects.toThrow('Quick Menu teachers read failed.');
    expect(client.from).toHaveBeenCalledTimes(1);
  });

  it('rejects technical and malformed reads instead of treating them as empty', async () => {
    teacherQuery.range.mockResolvedValue({data: null, error: {message: 'private database detail'}});
    userQuery.range.mockResolvedValue({data: [], error: null});

    await expect(readTeacherProfiles({organizationId: 'org-server'})).rejects.toThrow('Teachers read failed.');

    teacherQuery.range.mockResolvedValue({data: [{id: 'incomplete'}], error: null});
    await expect(readTeacherProfiles({organizationId: 'org-server'})).rejects.toThrow('invalid teacher list');
  });
});
