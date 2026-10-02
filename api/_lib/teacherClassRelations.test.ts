import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SupabaseActor} from './supabaseActor.js';

const {
  requireSupabaseActorMock,
  requireSupabaseAdminActorMock,
  getSupabaseServerClientMock,
  fromMock,
} = vi.hoisted(() => ({
  requireSupabaseActorMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  getSupabaseServerClientMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./supabase.js', () => ({
  getSupabaseServerClient: getSupabaseServerClientMock,
}));

import {
  createTeacherClassRelation,
  deleteTeacherClassRelation,
  listAuthorizedTeacherClassRelations,
} from './teacherClassRelations.js';

type QueryCall = {table: string; method: string; args: unknown[]};
const calls: QueryCall[] = [];
const queuedResults = new Map<string, unknown[]>();
const adminActor: SupabaseActor = {
  id: 'admin-1',
  organizationId: 'org-1',
  role: 'ADMIN',
  isActive: true,
};
const teacherActor: SupabaseActor = {
  id: 'teacher-user-1',
  organizationId: 'org-1',
  role: 'TEACHER',
  isActive: true,
};

function enqueue(table: string, method: string, result: unknown): void {
  const key = `${table}:${method}`;
  queuedResults.set(key, [...(queuedResults.get(key) ?? []), result]);
}

function nextResult(table: string, method: string): unknown {
  const key = `${table}:${method}`;
  const result = queuedResults.get(key)?.shift();
  if (result === undefined) throw new Error(`No mock result configured for ${key}.`);
  return result;
}

function makeQuery(table: string) {
  const builder: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of ['select', 'eq', 'in', 'insert', 'delete']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({table, method, args});
      return builder;
    };
  }
  for (const method of ['single', 'maybeSingle']) {
    builder[method] = () => nextResult(table, method);
  }
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(nextResult(table, 'await')).then(resolve, reject);
  return builder;
}

const relationRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'tcr-1',
  organization_id: 'org-1',
  is_active: true,
  teacher_id: 'teacher-profile-1',
  class_id: 'class-1',
  subject_id: 'subject-1',
  created_at: '2026-09-26T10:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(crypto, 'randomUUID').mockReturnValue('tcr-1' as ReturnType<typeof crypto.randomUUID>);
  calls.length = 0;
  queuedResults.clear();
  requireSupabaseActorMock.mockResolvedValue(teacherActor);
  requireSupabaseAdminActorMock.mockResolvedValue(adminActor);
  fromMock.mockImplementation((table: string) => makeQuery(table));
  getSupabaseServerClientMock.mockReturnValue({from: fromMock});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase teacher class relations', () => {
  it('reads only existing relations for the verified teacher and active classes in their organization', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-profile-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {
      data: [
        relationRow(),
        relationRow({id: 'tcr-other-teacher', teacher_id: 'other-profile'}),
        relationRow({id: 'tcr-malformed', teacher_id: null}),
        relationRow({id: 'tcr-foreign', class_id: 'foreign-class'}),
        relationRow({id: 'tcr-inactive', class_id: 'inactive-class'}),
      ],
      error: null,
    });
    enqueue('classes', 'await', {
      data: [{id: 'class-1'}],
      error: null,
    });

    await expect(listAuthorizedTeacherClassRelations('teacher-session')).resolves.toEqual([{
      id: 'tcr-1',
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
      createdAt: '2026-09-26T10:00:00.000Z',
    }]);
    expect(requireSupabaseActorMock).toHaveBeenCalledWith('teacher-session');
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'eq',
      args: ['teacher_id', 'teacher-profile-1'],
    });
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['is_active', true],
    });
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'in',
      args: ['id', ['class-1', 'foreign-class', 'inactive-class']],
    });
  });

  it('returns no classes after the teacher relation has been physically deleted', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-profile-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {data: [], error: null});

    await expect(listAuthorizedTeacherClassRelations('teacher-session')).resolves.toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(2);
    expect(calls.some((call) => call.table === 'classes')).toBe(false);
  });

  it('creates relations for ADMIN only after validating teacher, branch, active class, and tenant', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-profile-1',
        user_id: 'teacher-user-1',
        organization_id: 'org-1',
        branch_subject_id: 'subject-1',
        is_active: true,
      },
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'teacher-user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('subjects', 'maybeSingle', {data: {id: 'subject-1', organization_id: 'org-1', is_active: true}, error: null});
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'single', {data: relationRow(), error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow(), error: null});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).resolves.toMatchObject({id: 'tcr-1', classId: 'class-1', organizationId: 'org-1'});

    expect(requireSupabaseAdminActorMock).toHaveBeenCalledWith('admin-session');
    expect(calls.find((call) => call.method === 'insert')?.args[0]).toMatchObject({
      teacher_id: 'teacher-profile-1',
      class_id: 'class-1',
      subject_id: 'subject-1',
    });
    expect(calls.find((call) => call.method === 'insert')?.args[0]).toHaveProperty('organization_id', 'org-1');
  });

  it('rejects TEACHER relation creation before querying Supabase', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));

    await expect(createTeacherClassRelation('teacher-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).rejects.toThrow('ADMIN role required.');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('physically deletes a tenant-validated relation for ADMIN', async () => {
    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow(), error: null});
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-profile-1', user_id: 'teacher-user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'teacher-user-1', organization_id: 'org-1', role: 'TEACHER'},
      error: null,
    });
    enqueue('subjects', 'maybeSingle', {data: {id: 'subject-1', organization_id: 'org-1', is_active: true}, error: null});
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1'},
      error: null,
    });
    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow(), error: null});

    await expect(deleteTeacherClassRelation('admin-session', 'tcr-1'))
      .resolves.toMatchObject({id: 'tcr-1', classId: 'class-1'});
    expect(calls.filter((call) => call.table === 'teacher_class_relations' && call.method === 'delete')).toHaveLength(1);
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'eq',
      args: ['teacher_id', 'teacher-profile-1'],
    });
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'eq',
      args: ['class_id', 'class-1'],
    });
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('does not delete a relation whose class belongs to another organization', async () => {
    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow(), error: null});
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-profile-1', user_id: 'teacher-user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'teacher-user-1', organization_id: 'org-1', role: 'TEACHER'},
      error: null,
    });
    enqueue('subjects', 'maybeSingle', {data: {id: 'subject-1', organization_id: 'org-1', is_active: true}, error: null});
    enqueue('classes', 'maybeSingle', {data: null, error: null});

    await expect(deleteTeacherClassRelation('admin-session', 'tcr-1'))
      .rejects.toThrow('not found in the ADMIN organization');
    expect(calls.some((call) => call.method === 'delete')).toBe(false);
  });

  it('rejects TEACHER relation deletion before querying Supabase', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));

    await expect(deleteTeacherClassRelation('teacher-session', 'tcr-1'))
      .rejects.toThrow('ADMIN role required.');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('keeps ADMIN relation reads inside the verified organization', async () => {
    requireSupabaseActorMock.mockResolvedValue(adminActor);
    enqueue('classes', 'await', {
      data: [{id: 'class-1'}],
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {
      data: [relationRow(), relationRow({id: 'tcr-foreign', class_id: 'foreign-class'})],
      error: null,
    });
    enqueue('teachers', 'await', {
      data: [{id: 'teacher-profile-1', user_id: 'teacher-user-1', organization_id: 'org-1', is_active: true}],
      error: null,
    });
    enqueue('users', 'await', {
      data: [{id: 'teacher-user-1'}],
      error: null,
    });

    await expect(listAuthorizedTeacherClassRelations('admin-session')).resolves.toMatchObject([
      {id: 'tcr-1', organizationId: 'org-1'},
    ]);
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'users',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'users',
      method: 'eq',
      args: ['role', 'TEACHER'],
    });
  });

  it('returns a created relation when the ADMIN lists relations again', async () => {
    requireSupabaseActorMock.mockResolvedValue(adminActor);
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-1',
        user_id: 'teacher-user-1',
        organization_id: 'org-1',
        branch_subject_id: 'subject-1',
        is_active: true,
      },
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'teacher-user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('subjects', 'maybeSingle', {data: {id: 'subject-1', organization_id: 'org-1', is_active: true}, error: null});
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow({teacher_id: 'teacher-1'}), error: null});
    enqueue('teacher_class_relations', 'single', {
      data: relationRow({teacher_id: 'teacher-1'}),
      error: null,
    });
    enqueue('classes', 'await', {
      data: [{id: 'class-1'}],
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {
      data: [relationRow({teacher_id: 'teacher-1'})],
      error: null,
    });
    enqueue('teachers', 'await', {
      data: [{
        id: 'teacher-1',
        user_id: 'teacher-user-1',
        organization_id: 'org-1',
        is_active: true,
      }],
      error: null,
    });
    enqueue('users', 'await', {
      data: [{id: 'teacher-user-1'}],
      error: null,
    });

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).resolves.toMatchObject({id: 'tcr-1', teacherId: 'teacher-1'});
    await expect(listAuthorizedTeacherClassRelations('admin-session'))
      .resolves.toMatchObject([{id: 'tcr-1', teacherId: 'teacher-1', classId: 'class-1'}]);
  });

  it('does not turn ADMIN teacher lookup failures into a successful empty relation list', async () => {
    requireSupabaseActorMock.mockResolvedValue(adminActor);
    enqueue('classes', 'await', {
      data: [{id: 'class-1'}],
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {
      data: [relationRow()],
      error: null,
    });
    enqueue('teachers', 'await', {
      data: null,
      error: {code: '42P01', message: 'teachers unavailable'},
    });

    await expect(listAuthorizedTeacherClassRelations('admin-session'))
      .rejects.toThrow('ADMIN teacher lookup failed.');
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'in',
      args: ['class_id', ['class-1']],
    });
  });
});
