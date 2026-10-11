import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SupabaseActor} from './supabaseActor.js';

const {
  requireSupabaseAdminActorMock,
  requireSupabaseActorMock,
  getSupabaseServerClientMock,
  fromMock,
  teacherClassRelationsForTeacherReadMock,
  getAuthorizedTeacherStudentScopeMock,
} = vi.hoisted(() => ({
  requireSupabaseAdminActorMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  getSupabaseServerClientMock: vi.fn(),
  fromMock: vi.fn(),
  teacherClassRelationsForTeacherReadMock: vi.fn(async () => []),
  getAuthorizedTeacherStudentScopeMock: vi.fn(async () => ({relations: []})),
}));

vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./teacherClassRelations.js', () => ({
  teacherClassRelationsForTeacherRead: teacherClassRelationsForTeacherReadMock,
}));
vi.mock('./supabaseTeacherStudentRelations.js', () => ({
  getAuthorizedTeacherStudentScope: getAuthorizedTeacherStudentScopeMock,
}));

import {
  createStudentResourceBatch,
  deleteStudentResourceAssignment,
  listAuthorizedStudentResourceAssignments,
  previewStudentResourceAssignmentCleanup,
  updateStudentResourceAssignment,
} from './studentResourceAssignments.js';

type QueryCall = {table: string; method: string; args: unknown[]};
const ASSIGNMENT_COLUMNS_FOR_TEST =
  'id,organization_id,student_id,resource_id,teacher_id,assigned_by,is_active,assigned_start_page,assigned_end_page,target_date,daily_question_target,description,status,assigned_at,created_at,updated_at';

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
  for (const method of ['select', 'eq', 'in', 'insert', 'update', 'delete', 'order', 'range']) {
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

function queueValidTargets(
  studentIds: string[],
  classIds: string[] = [],
  resourceOverrides: Record<string, unknown> = {},
): void {
  enqueue('students', 'await', {
    data: studentIds.map((id, index) => ({
      id,
      organization_id: 'org-1',
      user_id: `user-${index + 1}`,
      class_id: classIds[index] || null,
      is_active: true,
    })),
    error: null,
  });
  enqueue('resources', 'maybeSingle', {
    data: {id: 'resource-1', organization_id: 'org-1', start_page: 5, end_page: 25, total_pages: 21, is_archived: false, is_deleted: false, ...resourceOverrides},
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
  requireSupabaseActorMock.mockResolvedValue(actor);
  teacherClassRelationsForTeacherReadMock.mockResolvedValue([]);
  getAuthorizedTeacherStudentScopeMock.mockResolvedValue({relations: []});
  fromMock.mockImplementation((table: string) => makeQuery(table));
  getSupabaseServerClientMock.mockReturnValue({from: fromMock});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase student resource assignment batches', () => {
  it('reads the canonical tenant table and treats an empty result as canonical', async () => {
    enqueue('student_resource_assignments', 'await', {data: [], error: null});

    await expect(listAuthorizedStudentResourceAssignments('session-admin')).resolves.toEqual([]);
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'select',
      args: [ASSIGNMENT_COLUMNS_FOR_TEST],
    });
  });

  it('limits student reads to the verified student profile', async () => {
    const studentActor: SupabaseActor = {...actor, id: 'student-user', role: 'STUDENT'};
    requireSupabaseActorMock.mockResolvedValueOnce(studentActor);
    enqueue('students', 'maybeSingle', {
      data: {id: 'student-1', organization_id: 'org-1', user_id: 'student-user'},
      error: null,
    });
    enqueue('student_resource_assignments', 'await', {data: [row('student-1')], error: null});

    await expect(listAuthorizedStudentResourceAssignments('student-session'))
      .resolves.toMatchObject([{studentId: 'student-1', resourceId: 'resource-1'}]);
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'in',
      args: ['student_id', ['student-1']],
    });
    expect(calls).not.toContainEqual({
      table: 'student_resource_assignments',
      method: 'in',
      args: ['student_id', ['student-other']],
    });
  });

  it('limits teacher reads to students in assigned classes or active private-tutor relations', async () => {
    const teacherActor: SupabaseActor = {...actor, id: 'teacher-user', role: 'TEACHER'};
    requireSupabaseActorMock.mockResolvedValueOnce(teacherActor);
    teacherClassRelationsForTeacherReadMock.mockResolvedValueOnce([{
      id: 'class-relation',
      organizationId: 'org-1',
      teacherId: 'teacher-profile',
      classId: 'class-1',
      subjectId: 'subject-1',
      isActive: true,
    }]);
    getAuthorizedTeacherStudentScopeMock.mockResolvedValueOnce({relations: [{
      id: 'private-relation',
      organizationId: 'org-1',
      teacherId: 'teacher-profile',
      studentId: 'private-student',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    }]});
    enqueue('students', 'await', {
      data: [{id: 'class-student', organization_id: 'org-1', class_id: 'class-1'}],
      error: null,
    });
    enqueue('students', 'await', {
      data: [{id: 'private-student', organization_id: 'org-1'}],
      error: null,
    });
    enqueue('student_resource_assignments', 'await', {
      data: [row('class-student'), row('private-student')],
      error: null,
    });

    await expect(listAuthorizedStudentResourceAssignments('teacher-session'))
      .resolves.toMatchObject([
        {studentId: 'class-student'},
        {studentId: 'private-student'},
      ]);
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'in',
      args: ['student_id', ['class-student', 'private-student']],
    });
  });

  it('updates only assignment fields within the actor organization', async () => {
    enqueue('student_resource_assignments', 'maybeSingle', {data: row('student-1'), error: null});
    enqueue('student_resource_assignments', 'maybeSingle', {
      data: row('student-1', {assigned_start_page: 7}),
      error: null,
    });

    await expect(updateStudentResourceAssignment('session-admin', 'assignment-student-1', {
      assignedStartPage: 7,
    })).resolves.toMatchObject({assignedStartPage: 7});
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'update',
      args: [expect.objectContaining({assigned_start_page: 7, updated_at: expect.any(String)})],
    });
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('preserves hard-delete semantics and scopes deletes to the actor organization', async () => {
    enqueue('student_resource_assignments', 'maybeSingle', {
      data: {id: 'assignment-student-1'},
      error: null,
    });

    await expect(deleteStudentResourceAssignment('session-admin', 'assignment-student-1')).resolves.toBeUndefined();
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'delete',
      args: [],
    });
    expect(calls).toContainEqual({
      table: 'student_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('returns an empty cleanup preview without querying Sheets or fabricating records', async () => {
    enqueue('student_resource_assignments', 'await', {data: [], error: null});

    await expect(previewStudentResourceAssignmentCleanup('session-admin')).resolves.toMatchObject({
      operation: 'STUDENT_RESOURCE_ASSIGNMENTS',
      organizationId: 'org-1',
      targetCount: 0,
      protectedRecords: {studentResourceAssignments: 0},
    });
    expect(fromMock).toHaveBeenCalledWith('student_resource_assignments');
  });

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
      args: ['id,organization_id,user_id,is_active,class_id'],
    });
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('uses topic bounds when the database resource range is invalid', async () => {
    queueValidTargets(['student-1'], [], {start_page: 1, end_page: 0, total_pages: 0});
    enqueue('resource_topics', 'await', {
      data: [{start_page: 7, end_page: 12}, {start_page: 13, end_page: 16}, {start_page: 25, end_page: 32}],
      error: null,
    });
    queueActiveAssignments([]);
    enqueue('student_resource_assignments', 'await', {data: [row('student-1', {assigned_start_page: 7, assigned_end_page: 32})], error: null});
    const request = input(['student-1']);
    request.assignment.assignedStartPage = 7;
    request.assignment.assignedEndPage = 32;

    const result = await createStudentResourceBatch('session-admin', request);

    expect(result.createdAssignments[0]).toMatchObject({assignedStartPage: 7, assignedEndPage: 32});
    expect(calls).toContainEqual({table: 'resource_topics', method: 'eq', args: ['resource_id', 'resource-1']});
    expect(calls.find((call) => call.table === 'student_resource_assignments' && call.method === 'insert')?.args[0])
      .toMatchObject([{assigned_start_page: 7, assigned_end_page: 32}]);
  });

  it('assigns a resource without page numbers when neither its range nor topics have pages', async () => {
    queueValidTargets(['student-1'], [], {start_page: 0, end_page: 0, total_pages: 20});
    enqueue('resource_topics', 'await', {data: [], error: null});
    queueActiveAssignments([]);
    enqueue('student_resource_assignments', 'await', {
      data: [row('student-1', {assigned_start_page: 0, assigned_end_page: 0})],
      error: null,
    });
    const request = input(['student-1']);
    request.assignment.assignedStartPage = 0;
    request.assignment.assignedEndPage = 0;

    const result = await createStudentResourceBatch('session-admin', request);

    expect(result.createdAssignments[0]).toMatchObject({assignedStartPage: 0, assignedEndPage: 0});
    expect(calls.find((call) => call.table === 'student_resource_assignments' && call.method === 'insert')?.args[0])
      .toMatchObject([{assigned_start_page: 0, assigned_end_page: 0}]);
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
      args: ['id,organization_id,user_id,is_active,class_id'],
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
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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
          data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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
          data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false, start_page: 5, end_page: 25, total_pages: 21},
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


describe('class and individual book deduplication', () => {
  it('skips a student whose class already has the book without creating an individual row', async () => {
    queueValidTargets(['student-1'], ['class-a']);
    enqueue('class_resource_assignments', 'await', {data:[{class_id:'class-a'}], error:null});
    queueActiveAssignments([]);
    const result = await createStudentResourceBatch('session-admin', input(['student-1']));
    expect(result).toMatchObject({createdCount:0, skippedCount:1, skippedStudentIds:['student-1'], createdAssignments:[]});
    expect(calls.some(call => call.table === 'student_resource_assignments' && call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({table:'class_resource_assignments', method:'eq', args:['organization_id','org-1']});
    expect(calls).toContainEqual({table:'class_resource_assignments', method:'eq', args:['resource_id','resource-1']});
    expect(calls).toContainEqual({table:'class_resource_assignments', method:'eq', args:['is_active',true]});
  });
  it('creates only the missing grant in a mixed batch with individual and class duplicates', async () => {
    queueValidTargets(['student-1','student-2','student-3'], ['class-a','class-b','class-c']);
    enqueue('class_resource_assignments', 'await', {data:[{class_id:'class-b'}], error:null});
    queueActiveAssignments([row('student-1')]);
    enqueue('student_resource_assignments', 'await', {data:[row('student-3')], error:null});
    const result = await createStudentResourceBatch('session-admin', input(['student-1','student-2','student-3']));
    expect(result.createdStudentIds).toEqual(['student-3']);
    expect(result.skippedStudentIds.sort()).toEqual(['student-1','student-2']);
    const insert = calls.find(call => call.table === 'student_resource_assignments' && call.method === 'insert');
    expect(insert?.args[0]).toHaveLength(1);
    expect(insert?.args[0]).toMatchObject([{student_id:'student-3'}]);
  });
});
