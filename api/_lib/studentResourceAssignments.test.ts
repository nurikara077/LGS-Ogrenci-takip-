import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SupabaseActor} from './supabaseActor.js';

const {
  requireSupabaseAdminActorMock,
  getSupabaseServerClientMock,
  fromMock,
} = vi.hoisted(() => ({
  requireSupabaseAdminActorMock: vi.fn(),
  getSupabaseServerClientMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: requireSupabaseAdminActorMock}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));

import {createStudentResourceBatch} from './studentResourceAssignments.js';

type QueryCall = {table: string; method: string; args: unknown[]};

const calls: QueryCall[] = [];
const queuedResults = new Map<string, unknown[]>();
const actor: SupabaseActor = {
  id: 'admin-1',
  organizationId: 'org-1',
  role: 'ADMIN',
  isActive: true,
};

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
  for (const method of ['select', 'eq', 'in', 'insert']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({table, method, args});
      return builder;
    };
  }
  builder.maybeSingle = () => nextResult(table, 'maybeSingle');
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(nextResult(table, 'await')).then(resolve, reject);
  return builder;
}

const row = (studentId: string, overrides: Record<string, unknown> = {}) => ({
  id: `assignment-${studentId}`,
  organization_id: 'org-1',
  student_id: studentId,
  resource_id: 'resource-1',
  teacher_id: null,
  assigned_by: 'admin-1',
  is_active: true,
  assigned_start_page: 5,
  assigned_end_page: 25,
  target_date: '2026-12-31',
  daily_question_target: 20,
  description: 'Complete chapter 1',
  status: 'ACTIVE',
  assigned_at: '2026-10-01T10:00:00.000Z',
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-01T10:00:00.000Z',
  ...overrides,
});

function queueValidTargets(studentIds: string[]): void {
  enqueue('students', 'await', {
    data: studentIds.map((id, index) => ({
      id,
      organization_id: 'org-1',
      user_id: `user-${index + 1}`,
      is_active: true,
    })),
    error: null,
  });
  enqueue('resources', 'maybeSingle', {
    data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
    error: null,
  });
  enqueue('users', 'await', {
    data: studentIds.map((_, index) => ({
      id: `user-${index + 1}`,
      organization_id: 'org-1',
      role: 'STUDENT',
    })),
    error: null,
  });
}

function queueActiveAssignments(rows: unknown[]): void {
  enqueue('student_resource_assignments', 'await', {data: rows, error: null});
}

const input = (studentIds: string[]) => ({
  resourceId: 'resource-1',
  studentIds,
  assignment: {
    assignedStartPage: 5,
    assignedEndPage: 25,
    targetDate: '2026-12-31',
    dailyQuestionTarget: 20,
    description: ' Complete chapter 1 ',
  },
});

const diagnosticDatabaseError = {
  code: 'XX000',
  message: 'Database operation failed.',
  details: 'A safe diagnostic detail.',
  hint: 'A safe diagnostic hint.',
  status: 500,
  studentId: 'sensitive-student-id',
  resourceId: 'sensitive-resource-id',
  organizationId: 'sensitive-organization-id',
  payload: {password: 'sensitive-password'},
};

function expectSafeDiagnostic(stage: string) {
  return [
    'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED',
    {
      event: 'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED',
      stage,
      code: diagnosticDatabaseError.code,
      message: diagnosticDatabaseError.message,
      details: diagnosticDatabaseError.details,
      hint: diagnosticDatabaseError.hint,
      status: diagnosticDatabaseError.status,
    },
  ];
}

function expectUniqueViolationDiagnostic() {
  return [
    'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED',
    {
      event: 'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED',
      stage: 'assignment_insert',
      code: '23505',
    },
  ];
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  queuedResults.clear();
  requireSupabaseAdminActorMock.mockResolvedValue(actor);
  fromMock.mockImplementation((table: string) => makeQuery(table));
  getSupabaseServerClientMock.mockReturnValue({from: fromMock});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase student resource assignment batches', () => {
  it('creates a single ADMIN student assignment with verified tenant, actor and personal fields', async () => {
    queueValidTargets(['student-1']);
    queueActiveAssignments([]);
    enqueue('student_resource_assignments', 'await', {
      data: [row('student-1')],
      error: null,
    });

    const result = await createStudentResourceBatch('session-admin', input(['student-1']));

    expect(result).toMatchObject({
      createdStudentIds: ['student-1'],
      skippedStudentIds: [],
      createdCount: 1,
      skippedCount: 0,
      createdAssignments: [{
        studentId: 'student-1',
        resourceId: 'resource-1',
        organizationId: 'org-1',
        assignedBy: 'admin-1',
        teacherId: null,
        assignedStartPage: 5,
        assignedEndPage: 25,
        targetDate: '2026-12-31',
        dailyQuestionTarget: 20,
        description: 'Complete chapter 1',
        status: 'ACTIVE',
        isActive: true,
      }],
    });
    const insert = calls.find((call) => call.table === 'student_resource_assignments' && call.method === 'insert');
    expect(insert?.args[0]).toMatchObject([{
      organization_id: 'org-1',
      student_id: 'student-1',
      resource_id: 'resource-1',
      teacher_id: null,
      assigned_by: 'admin-1',
      assigned_start_page: 5,
      assigned_end_page: 25,
      target_date: '2026-12-31',
      daily_question_target: 20,
      description: 'Complete chapter 1',
      status: 'ACTIVE',
      is_active: true,
    }]);
    expect(insert?.args[0][0]).toHaveProperty('id');
    expect(insert?.args[0]).toMatchObject([{student_id: 'student-1'}]);
    expect(insert?.args[0][0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(calls).toContainEqual({
      table: 'students',
      method: 'select',
      args: ['id,organization_id,user_id,is_active'],
    });
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('creates one bulk insert for multiple students and skips an existing active duplicate', async () => {
    queueValidTargets(['student-1', 'student-2']);
    queueActiveAssignments([row('student-1', {assigned_end_page: 12})]);
    enqueue('student_resource_assignments', 'await', {
      data: [row('student-2')],
      error: null,
    });

    const result = await createStudentResourceBatch('session-admin', input(['student-1', 'student-2', 'student-2']));

    expect(result.createdStudentIds).toEqual(['student-2']);
    expect(result.skippedStudentIds).toEqual(['student-1']);
    expect(result.skippedAssignments[0]?.assignedEndPage).toBe(12);
    const inserts = calls.filter((call) => call.table === 'student_resource_assignments' && call.method === 'insert');
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.args[0]).toHaveLength(1);
    expect(calls).toContainEqual({
      table: 'students',
      method: 'in',
      args: ['id', ['student-1', 'student-2']],
    });
    expect(calls).toContainEqual({
      table: 'students',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'students',
      method: 'select',
      args: ['id,organization_id,user_id,is_active'],
    });
    expect(calls).toContainEqual({
      table: 'users',
      method: 'in',
      args: ['id', ['user-1', 'user-2']],
    });
  });

  it('rejects a student missing from the organization-scoped students lookup', async () => {
    enqueue('students', 'await', {data: [], error: null});
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });

    await expect(createStudentResourceBatch('session-admin', input(['student-other'])))
      .rejects.toThrow("Student was not found in the ADMIN's organization.");
    expect(fromMock).not.toHaveBeenCalledWith('student_resource_assignments');
    expect(calls).toContainEqual({
      table: 'students',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('rejects an inactive student before checking its user or inserting', async () => {
    enqueue('students', 'await', {
      data: [{
        id: 'student-1',
        organization_id: 'org-1',
        user_id: 'user-1',
        is_active: false,
      }],
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });

    await expect(createStudentResourceBatch('session-admin', input(['student-1'])))
      .rejects.toThrow("Student was not found in the ADMIN's organization.");
    expect(fromMock).not.toHaveBeenCalledWith('users');
    expect(fromMock).not.toHaveBeenCalledWith('student_resource_assignments');
  });

  it('rejects a student row returned for another organization', async () => {
    enqueue('students', 'await', {
      data: [{
        id: 'student-1',
        organization_id: 'org-other',
        user_id: 'user-1',
        is_active: true,
      }],
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });

    await expect(createStudentResourceBatch('session-admin', input(['student-1'])))
      .rejects.toThrow("Student was not found in the ADMIN's organization.");
    expect(fromMock).not.toHaveBeenCalledWith('users');
    expect(fromMock).not.toHaveBeenCalledWith('student_resource_assignments');
  });

  it('rejects a linked student account from another tenant', async () => {
    enqueue('students', 'await', {
      data: [{
        id: 'student-1',
        organization_id: 'org-1',
        user_id: 'user-1',
        is_active: true,
      }],
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });
    enqueue('users', 'await', {data: [], error: null});

    await expect(createStudentResourceBatch('session-admin', input(['student-1'])))
      .rejects.toThrow("Student was not found in the ADMIN's organization.");
    expect(calls).toContainEqual({
      table: 'users',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'users',
      method: 'in',
      args: ['id', ['user-1']],
    });
  });

  it('rejects a resource outside the ADMIN tenant or unavailable for assignment', async () => {
    enqueue('students', 'await', {
      data: [{
        id: 'student-1',
        organization_id: 'org-1',
        user_id: 'user-1',
        is_active: true,
      }],
      error: null,
    });
    enqueue('resources', 'maybeSingle', {data: null, error: null});

    await expect(createStudentResourceBatch('session-admin', input(['student-1'])))
      .rejects.toThrow("Resource was not found in the ADMIN's organization.");
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('does not insert a second row when an active assignment already exists', async () => {
    queueValidTargets(['student-1']);
    queueActiveAssignments([row('student-1')]);

    const result = await createStudentResourceBatch('session-admin', input(['student-1']));

    expect(result.createdCount).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(result.skippedAssignments[0]?.id).toBe('assignment-student-1');
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('recovers a unique-index race by skipping the winner and inserting remaining students', async () => {
    queueValidTargets(['student-1', 'student-2']);
    queueActiveAssignments([]);
    enqueue('student_resource_assignments', 'await', {
      data: null,
      error: {code: '23505'},
    });
    enqueue('student_resource_assignments', 'await', {
      data: [row('student-1')],
      error: null,
    });
    enqueue('student_resource_assignments', 'await', {
      data: [row('student-2')],
      error: null,
    });

    const result = await createStudentResourceBatch('session-admin', input(['student-1', 'student-2']));

    expect(result.createdStudentIds).toEqual(['student-2']);
    expect(result.skippedStudentIds).toEqual(['student-1']);
    const inserts = calls.filter((call) => call.table === 'student_resource_assignments' && call.method === 'insert');
    expect(inserts).toHaveLength(2);
    expect(inserts[0]?.args[0]).toHaveLength(2);
    expect(inserts[1]?.args[0]).toMatchObject([{student_id: 'student-2'}]);
  });

  it.each([
    {
      name: 'student_profile_lookup',
      stages: ['student_profile_lookup'],
      expectedMessage: 'Student profile lookup failed.',
      setup: () => {
        enqueue('students', 'await', {data: null, error: diagnosticDatabaseError});
        enqueue('resources', 'maybeSingle', {
          data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
          error: null,
        });
      },
    },
    {
      name: 'resource_lookup',
      stages: ['resource_lookup'],
      expectedMessage: 'Resource lookup failed.',
      setup: () => {
        enqueue('students', 'await', {
          data: [{id: 'student-1', organization_id: 'org-1', user_id: 'user-1', is_active: true}],
          error: null,
        });
        enqueue('resources', 'maybeSingle', {data: null, error: diagnosticDatabaseError});
      },
    },
    {
      name: 'student_user_lookup',
      stages: ['student_user_lookup'],
      expectedMessage: 'Student account lookup failed.',
      setup: () => {
        enqueue('students', 'await', {
          data: [{id: 'student-1', organization_id: 'org-1', user_id: 'user-1', is_active: true}],
          error: null,
        });
        enqueue('resources', 'maybeSingle', {
          data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
          error: null,
        });
        enqueue('users', 'await', {data: null, error: diagnosticDatabaseError});
      },
    },
    {
      name: 'assignment_lookup',
      stages: ['assignment_lookup'],
      expectedMessage: 'Student resource assignment lookup failed.',
      setup: () => {
        queueValidTargets(['student-1']);
        enqueue('student_resource_assignments', 'await', {data: null, error: diagnosticDatabaseError});
      },
    },
    {
      name: 'assignment_insert',
      stages: ['assignment_insert'],
      expectedMessage: 'Student resource assignment create failed.',
      setup: () => {
        queueValidTargets(['student-1']);
        queueActiveAssignments([]);
        enqueue('student_resource_assignments', 'await', {data: null, error: diagnosticDatabaseError});
      },
    },
    {
      name: 'assignment_retry_lookup',
      stages: ['assignment_insert', 'assignment_retry_lookup'],
      expectedMessage: 'Student resource assignment lookup failed.',
      setup: () => {
        queueValidTargets(['student-1']);
        queueActiveAssignments([]);
        enqueue('student_resource_assignments', 'await', {data: null, error: {code: '23505'}});
        enqueue('student_resource_assignments', 'await', {data: null, error: diagnosticDatabaseError});
      },
    },
    {
      name: 'assignment_retry_insert',
      stages: ['assignment_insert', 'assignment_retry_insert'],
      expectedMessage: 'Student resource assignment create failed.',
      setup: () => {
        queueValidTargets(['student-1']);
        queueActiveAssignments([]);
        enqueue('student_resource_assignments', 'await', {data: null, error: {code: '23505'}});
        queueActiveAssignments([]);
        enqueue('student_resource_assignments', 'await', {data: null, error: diagnosticDatabaseError});
      },
    },
  ])('$name logs only allowlisted Supabase details and preserves the existing error', async ({
    stages,
    expectedMessage,
    setup,
  }) => {
    setup();
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(createStudentResourceBatch('session-admin', input(['student-1'])))
      .rejects.toThrow(expectedMessage);

    const expectedLogs = stages.length > 1
      ? [expectUniqueViolationDiagnostic(), ...stages.slice(1).map(expectSafeDiagnostic)]
      : stages.map(expectSafeDiagnostic);
    expect(logSpy.mock.calls).toEqual(expectedLogs);
  });
});
