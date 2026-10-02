import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {adminActorMock, clientMock, fromMock} = vi.hoisted(() => ({
  adminActorMock: vi.fn(),
  clientMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: adminActorMock}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: clientMock}));
import {archiveTeacher, listArchivedTeachers, reactivateTeacher} from './supabaseTeachersRepository.js';

type QueryCall = {table: string; method: string; args: unknown[]};
const calls: QueryCall[] = [];
const queuedResults = new Map<string, unknown[]>();
const actor = {id: 'admin-1', organizationId: 'org-1', role: 'ADMIN' as const, isActive: true as const};

function enqueue(table: string, terminal: string, result: unknown): void {
  const key = `${table}:${terminal}`;
  queuedResults.set(key, [...(queuedResults.get(key) ?? []), result]);
}

function nextResult(table: string, terminal: string): unknown {
  const key = `${table}:${terminal}`;
  const result = queuedResults.get(key)?.shift();
  if (result === undefined) throw new Error(`No mock result configured for ${key}.`);
  return result;
}

function makeQuery(table: string) {
  const builder: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of ['select', 'eq', 'in', 'order', 'update']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({table, method, args});
      return builder;
    };
  }
  builder.maybeSingle = () => nextResult(table, 'maybeSingle');
  builder.range = (...args: unknown[]) => {
    calls.push({table, method: 'range', args});
    return nextResult(table, 'range');
  };
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(nextResult(table, 'await')).then(resolve, reject);
  return builder;
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  queuedResults.clear();
  adminActorMock.mockResolvedValue(actor);
  fromMock.mockImplementation((table: string) => makeQuery(table));
  clientMock.mockReturnValue({from: fromMock});
});

afterEach(() => vi.restoreAllMocks());

describe('Supabase teacher archive and reactivation', () => {
  it('soft-archives teacher, user, and active class relations without deleting history', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('teachers', 'maybeSingle', {data: {id: 'teacher-1', is_active: false}, error: null});
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false},
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {data: [{id: 'relation-1'}], error: null});

    await expect(archiveTeacher('admin-session', 'teacher-1')).resolves.toBeUndefined();

    expect(calls).toContainEqual({table: 'teachers', method: 'update', args: [{is_active: false}]});
    expect(calls).toContainEqual({table: 'users', method: 'update', args: [{is_active: false}]});
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'update',
      args: [expect.objectContaining({is_active: false, updated_at: expect.any(String)})],
    });
    expect(calls).toContainEqual({table: 'teacher_class_relations', method: 'eq', args: ['organization_id', 'org-1']});
    expect(calls).toContainEqual({table: 'teacher_class_relations', method: 'eq', args: ['teacher_id', 'teacher-1']});
    expect(calls.some((call) => call.method === 'delete')).toBe(false);
    expect(fromMock).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(fromMock).not.toHaveBeenCalledWith('teacher_resource_assignments');
    expect(calls.filter((call) =>
      call.table === 'teacher_student_relations' || call.table === 'teacher_resource_assignments')).toEqual([]);
    expect(fromMock).not.toHaveBeenCalledWith('daily_tasks');
    expect(fromMock).not.toHaveBeenCalledWith('study_records');
  });

  it('does not modify student or resource assignments when archive rolls back after a failure', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {data: [{id: 'relation-1'}], error: null});
    enqueue('teachers', 'maybeSingle', {data: null, error: {code: 'XX000'}});
    enqueue('teachers', 'await', {data: null, error: null});
    enqueue('teacher_class_relations', 'await', {data: [{id: 'relation-1'}], error: null});

    await expect(archiveTeacher('admin-session', 'teacher-1')).rejects.toThrow();

    expect(fromMock).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(fromMock).not.toHaveBeenCalledWith('teacher_resource_assignments');
  });

  it('reactivates only matching archived teacher and account without reactivating old class relations', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: false},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {
        id: 'user-1', organization_id: 'org-1', role: 'TEACHER',
        email: 'teacher@example.test', display_name: 'Teacher One', is_active: true,
      },
      error: null,
    });
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1',
        branch_subject_id: 'subject-1', is_active: true,
      },
      error: null,
    });

    await expect(reactivateTeacher('admin-session', 'teacher-1')).resolves.toMatchObject({
      teacher: {id: 'teacher-1', userId: 'user-1', organizationId: 'org-1'},
      user: {id: 'user-1', is_active: true},
    });

    expect(calls).toContainEqual({table: 'users', method: 'update', args: [{is_active: true}]});
    expect(calls).toContainEqual({table: 'teachers', method: 'update', args: [{is_active: true}]});
    expect(fromMock).not.toHaveBeenCalledWith('teacher_class_relations');
    expect(fromMock).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(fromMock).not.toHaveBeenCalledWith('teacher_resource_assignments');
    expect(calls.filter((call) =>
      call.table === 'teacher_student_relations' || call.table === 'teacher_resource_assignments')).toEqual([]);
  });

  it('preserves student relations and resource assignments across an archive then reactivate cycle', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('teacher_class_relations', 'await', {data: [{id: 'relation-1'}], error: null});
    enqueue('teachers', 'maybeSingle', {data: {id: 'teacher-1', is_active: false}, error: null});
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false},
      error: null,
    });

    await expect(archiveTeacher('admin-session', 'teacher-1')).resolves.toBeUndefined();

    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: false},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false},
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {
        id: 'user-1', organization_id: 'org-1', role: 'TEACHER',
        email: 'teacher@example.test', display_name: 'Teacher One', is_active: true,
      },
      error: null,
    });
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1',
        branch_subject_id: 'subject-1', is_active: true,
      },
      error: null,
    });

    await expect(reactivateTeacher('admin-session', 'teacher-1')).resolves.toMatchObject({
      teacher: {id: 'teacher-1'},
      user: {id: 'user-1', is_active: true},
    });

    // Student relations and resource assignments are never read or written by either step.
    expect(fromMock).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(fromMock).not.toHaveBeenCalledWith('teacher_resource_assignments');
    expect(calls.filter((call) =>
      call.table === 'teacher_student_relations' || call.table === 'teacher_resource_assignments')).toEqual([]);

    // Existing teacher-class design: archive deactivates, reactivation never reopens them.
    const classRelationUpdates = calls.filter((call) =>
      call.table === 'teacher_class_relations' && call.method === 'update');
    expect(classRelationUpdates).toHaveLength(1);
    expect(classRelationUpdates[0].args[0]).toEqual(expect.objectContaining({is_active: false}));
    expect(calls.some((call) => call.method === 'delete')).toBe(false);
  });

  it('lists only teachers whose profile and account are archived in the trusted tenant', async () => {
    enqueue('teachers', 'range', {
      data: [
        {id: 'teacher-1', organization_id: 'org-1', user_id: 'user-1', branch_subject_id: 'subject-1', is_active: false},
        {id: 'teacher-active', organization_id: 'org-1', user_id: 'user-2', branch_subject_id: 'subject-1', is_active: true},
      ],
      error: null,
    });
    enqueue('users', 'range', {
      data: [
        {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', email: 'archived@example.test', display_name: 'Archived Teacher', is_active: false},
        {id: 'user-2', organization_id: 'org-1', role: 'TEACHER', email: 'active@example.test', display_name: 'Active Teacher', is_active: true},
      ],
      error: null,
    });

    await expect(listArchivedTeachers('admin-session')).resolves.toEqual([{
      id: 'teacher-1',
      userId: 'user-1',
      branchSubjectId: 'subject-1',
      fullName: 'Archived Teacher',
      email: 'archived@example.test',
    }]);

    expect(adminActorMock).toHaveBeenCalledWith('admin-session');
    expect(calls).toContainEqual({table: 'teachers', method: 'eq', args: ['organization_id', 'org-1']});
    expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['organization_id', 'org-1']});
  });
});
