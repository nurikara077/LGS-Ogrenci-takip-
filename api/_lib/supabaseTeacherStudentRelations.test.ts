import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SupabaseActor} from './supabaseActor.js';

const {requireSupabaseActorMock, requireSupabaseAdminActorMock, getSupabaseServerClientMock, fromMock} = vi.hoisted(() => ({
  requireSupabaseActorMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  getSupabaseServerClientMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));

import {
  createTeacherStudentRelation,
  deactivateTeacherStudentRelation,
  listAuthorizedTeacherStudentRelations,
} from './supabaseTeacherStudentRelations.js';

type QueryCall = {table: string; method: string; args: unknown[]};
const calls: QueryCall[] = [];
const queuedResults = new Map<string, unknown[]>();
const adminActor: SupabaseActor = {id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true};
const teacherActor: SupabaseActor = {id: 'teacher-user-1', organizationId: 'org-1', role: 'TEACHER', isActive: true};

function enqueue(table: string, method: string, result: unknown): void {
  const key = `${table}:${method}`;
  queuedResults.set(key, [...(queuedResults.get(key) ?? []), result]);
}

function nextResult(table: string, method: string): unknown {
  const result = queuedResults.get(`${table}:${method}`)?.shift();
  if (result === undefined) throw new Error(`No mock result configured for ${table}:${method}.`);
  return result;
}

function makeQuery(table: string) {
  const builder: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of ['select', 'eq', 'order', 'range', 'maybeSingle', 'insert', 'update', 'in']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({table, method, args});
      if (method === 'maybeSingle') return nextResult(table, method);
      return builder;
    };
  }
  builder.single = () => nextResult(table, 'single');
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(nextResult(table, 'await')).then(resolve, reject);
  return builder;
}

const relationRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'relation-1',
  organization_id: 'org-1',
  teacher_id: 'teacher-current',
  student_id: 'student-current',
  relation_type: 'PRIVATE_TUTOR',
  is_active: true,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  queuedResults.clear();
  requireSupabaseActorMock.mockResolvedValue(adminActor);
  requireSupabaseAdminActorMock.mockResolvedValue(adminActor);
  fromMock.mockImplementation((table: string) => makeQuery(table));
  getSupabaseServerClientMock.mockReturnValue({from: fromMock});
});

afterEach(() => vi.restoreAllMocks());

describe('Supabase teacher-student relations', () => {
  it('returns an empty list for an empty relation table', async () => {
    enqueue('teacher_student_relations', 'await', {data: [], error: null});

    await expect(listAuthorizedTeacherStudentRelations('admin-session')).resolves.toEqual([]);
    expect(calls).toContainEqual({
      table: 'teacher_student_relations',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('limits teacher reads to the verified profile and actor organization', async () => {
    requireSupabaseActorMock.mockResolvedValue(teacherActor);
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-current',
        organization_id: 'org-1',
        user_id: teacherActor.id,
        is_active: true,
      },
      error: null,
    });
    enqueue('teacher_student_relations', 'await', {data: [relationRow()], error: null});

    await expect(listAuthorizedTeacherStudentRelations('teacher-session')).resolves.toEqual([{
      id: 'relation-1',
      organizationId: 'org-1',
      teacherId: 'teacher-current',
      studentId: 'student-current',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    }]);
    expect(calls).toContainEqual({
      table: 'teacher_student_relations',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'teacher_student_relations',
      method: 'eq',
      args: ['teacher_id', 'teacher-current'],
    });
  });

  it('rejects rows that escape the verified tenant instead of returning them', async () => {
    enqueue('teacher_student_relations', 'await', {
      data: [relationRow({organization_id: 'org-other'})],
      error: null,
    });

    await expect(listAuthorizedTeacherStudentRelations('admin-session'))
      .rejects.toThrow('invalid teacher-student relation');
  });

  it('creates a relation using validated current profile IDs and tenant data', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {
        id: 'teacher-current',
        organization_id: 'org-1',
        user_id: 'teacher-user-1',
        is_active: true,
      },
      error: null,
    });
    enqueue('users', 'maybeSingle', {
      data: {id: 'teacher-user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    enqueue('students', 'maybeSingle', {
      data: {id: 'student-current', organization_id: 'org-1', is_active: true, class_id: null},
      error: null,
    });
    enqueue('teacher_student_relations', 'maybeSingle', {data: null, error: null});
    enqueue('teacher_student_relations', 'single', {
      data: relationRow(),
      error: null,
    });
    await expect(createTeacherStudentRelation('admin-session', {
      teacherId: 'teacher-current',
      studentId: 'student-current',
      relationType: 'PRIVATE_TUTOR',
    })).resolves.toMatchObject({
      organizationId: 'org-1',
      teacherId: 'teacher-current',
      studentId: 'student-current',
      isActive: true,
    });
    expect(calls.find((call) => call.method === 'insert')?.args[0]).toMatchObject({
      id: expect.stringMatching(/^tsr-/),
      organization_id: 'org-1',
      teacher_id: 'teacher-current',
      student_id: 'student-current',
      relation_type: 'PRIVATE_TUTOR',
      is_active: true,
    });
  });

  it('deactivates only a relation owned by the admin organization', async () => {
    enqueue('teacher_student_relations', 'maybeSingle', {
      data: {...relationRow(), is_active: false},
      error: null,
    });

    await expect(deactivateTeacherStudentRelation('admin-session', 'relation-1'))
      .resolves.toMatchObject({id: 'relation-1', organizationId: 'org-1', isActive: false});
    expect(calls).toContainEqual({
      table: 'teacher_student_relations',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls.find((call) => call.method === 'update')?.args[0]).toMatchObject({is_active: false});
  });
});
