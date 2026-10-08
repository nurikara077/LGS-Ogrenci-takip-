import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SupabaseActor} from './supabaseActor.js';

const {
  requireSupabaseActorMock,
  requireSupabaseAdminActorMock,
  getSupabaseServerClientMock,
  fromMock,
  teacherClassRelationsForTeacherReadMock,
} = vi.hoisted(() => ({
  requireSupabaseActorMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  getSupabaseServerClientMock: vi.fn(),
  fromMock: vi.fn(),
  teacherClassRelationsForTeacherReadMock: vi.fn(),
}));

vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./supabase.js', () => ({
  getSupabaseServerClient: getSupabaseServerClientMock,
}));
vi.mock('./teacherClassRelations.js', () => ({
  teacherClassRelationsForTeacherRead: teacherClassRelationsForTeacherReadMock,
}));

import {
  createClassResourceAssignment,
  deactivateClassResourceAssignment,
  listClassResourceAssignments,
} from './classResourceAssignments.js';

type QueryCall = {table: string; method: string; args: unknown[]};

const calls: QueryCall[] = [];
const queuedResults = new Map<string, unknown[]>();
const actor: SupabaseActor = {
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
const studentActor: SupabaseActor = {
  id: 'student-user-1',
  organizationId: 'org-1',
  role: 'STUDENT',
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
  for (const method of ['select', 'eq', 'in', 'insert', 'update', 'delete']) {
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

const assignmentRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'cra-1',
  organization_id: 'org-1',
  class_id: 'class-1',
  resource_id: 'resource-1',
  assigned_by: 'admin-1',
  is_active: true,
  assigned_at: '2026-09-25T10:00:00.000Z',
  created_at: '2026-09-25T10:00:00.000Z',
  updated_at: '2026-09-25T10:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  queuedResults.clear();
  teacherClassRelationsForTeacherReadMock.mockResolvedValue([]);
  requireSupabaseActorMock.mockResolvedValue(actor);
  requireSupabaseAdminActorMock.mockResolvedValue(actor);
  fromMock.mockImplementation((table: string) => makeQuery(table));
  getSupabaseServerClientMock.mockReturnValue({from: fromMock});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('Supabase class resource assignments service', () => {
  it.each([actor, teacherActor])('logs only allowed list error diagnostics for $role and preserves the generic exception', async (verifiedActor) => {
    requireSupabaseActorMock.mockResolvedValue(verifiedActor);
    teacherClassRelationsForTeacherReadMock.mockResolvedValue([
      {id: 'tcr-active', teacherId: 'teacher-profile-1', classId: 'class-active', subjectId: 'subject-1'},
    ]);
    const allowedFields = {
      code: '42703',
      message: 'column class_resource_assignments.assigned_at does not exist',
      details: 'The selected column is unavailable.',
      hint: 'Check the selected columns.',
      status: 400,
    };
    const sensitiveFields = {
      token: 'secret-token',
      cookie: 'secret-cookie',
      session: 'secret-session',
      requestBody: {password: 'secret-body-password'},
      serviceRoleKey: 'secret-service-role-key',
      password: 'secret-password',
      classId: 'secret-class-id',
      resourceId: 'secret-resource-id',
      organizationId: verifiedActor.organizationId,
      userId: verifiedActor.id,
      teacherId: 'teacher-profile-1',
      studentId: 'secret-student-id',
    };
    enqueue('class_resource_assignments', 'await', {
      data: null,
      error: {...allowedFields, ...sensitiveFields},
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(listClassResourceAssignments('secret-session'))
        .rejects.toEqual(new Error('Class resource assignment list failed.'));
      expect(logSpy.mock.calls).toEqual([[
        'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
        {
          event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
          stage: 'assignment_list',
          ...allowedFields,
        },
      ]]);
      const logged = JSON.stringify(logSpy.mock.calls);
      for (const value of Object.values(sensitiveFields)) {
        expect(logged).not.toContain(typeof value === 'string' ? value : JSON.stringify(value));
      }
    } finally {
      logSpy.mockRestore();
    }
  });

  it('lists active assignments only from the verified ADMIN organization', async () => {
    enqueue('class_resource_assignments', 'await', {
      data: [assignmentRow()],
      error: null,
    });

    await expect(listClassResourceAssignments('session-admin')).resolves.toEqual([{
      id: 'cra-1',
      organizationId: 'org-1',
      classId: 'class-1',
      resourceId: 'resource-1',
      assignedBy: 'admin-1',
      isActive: true,
      assignedAt: '2026-09-25T10:00:00.000Z',
      createdAt: '2026-09-25T10:00:00.000Z',
      updatedAt: '2026-09-25T10:00:00.000Z',
    }]);
    expect(requireSupabaseActorMock).toHaveBeenCalledWith('session-admin');
    expect(calls.filter((call) => call.method === 'eq')).toEqual([
      {table: 'class_resource_assignments', method: 'eq', args: ['organization_id', 'org-1']},
      {table: 'class_resource_assignments', method: 'eq', args: ['is_active', true]},
    ]);
  });

  it('lists TEACHER assignments only for active classes linked to the verified teacher and organization', async () => {
    requireSupabaseActorMock.mockResolvedValue(teacherActor);
    teacherClassRelationsForTeacherReadMock.mockResolvedValue([
      {id: 'tcr-active', teacherId: 'teacher-profile-1', classId: 'class-active', subjectId: 'subject-1'},
    ]);
    enqueue('class_resource_assignments', 'await', {
      data: [assignmentRow({class_id: 'class-active'})],
      error: null,
    });

    await expect(listClassResourceAssignments('teacher-session')).resolves.toMatchObject([
      {classId: 'class-active', organizationId: 'org-1'},
    ]);
    expect(requireSupabaseActorMock).toHaveBeenCalledWith('teacher-session');
    expect(requireSupabaseAdminActorMock).not.toHaveBeenCalled();
    expect(teacherClassRelationsForTeacherReadMock).toHaveBeenCalledWith(teacherActor);
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['is_active', true],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'in',
      args: ['class_id', ['class-active']],
    });
  });

  it('lists only the active class assignments belonging to the authenticated student', async () => {
    requireSupabaseActorMock.mockResolvedValue(studentActor);
    enqueue('students', 'maybeSingle', {
      data: {
        id: 'student-profile-1',
        organization_id: 'org-1',
        user_id: 'student-user-1',
        class_id: 'class-student',
        is_active: true,
      },
      error: null,
    });
    enqueue('class_resource_assignments', 'await', {
      data: [assignmentRow({class_id: 'class-student'})],
      error: null,
    });

    await expect(listClassResourceAssignments('student-session')).resolves.toMatchObject([
      {classId: 'class-student', organizationId: 'org-1'},
    ]);
    expect(calls).toContainEqual({
      table: 'students',
      method: 'eq',
      args: ['user_id', 'student-user-1'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['class_id', 'class-student'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['is_active', true],
    });
  });

  it('does not list class assignments for a student without an active class profile', async () => {
    requireSupabaseActorMock.mockResolvedValue(studentActor);
    enqueue('students', 'maybeSingle', {
      data: {
        id: 'student-profile-1',
        organization_id: 'org-1',
        user_id: 'student-user-1',
        class_id: null,
        is_active: true,
      },
      error: null,
    });

    await expect(listClassResourceAssignments('student-session')).resolves.toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(1);
    expect(calls.some((call) => call.table === 'class_resource_assignments')).toBe(false);
  });

  it('does not query class assignments when the teacher has no active classes', async () => {
    requireSupabaseActorMock.mockResolvedValue(teacherActor);
    teacherClassRelationsForTeacherReadMock.mockResolvedValue([]);

    await expect(listClassResourceAssignments('teacher-session')).resolves.toEqual([]);
    expect(teacherClassRelationsForTeacherReadMock).toHaveBeenCalledWith(teacherActor);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('creates an assignment using organization and assignedBy from the verified actor only', async () => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });
    enqueue('class_resource_assignments', 'single', {
      data: assignmentRow(),
      error: null,
    });
    const input = {
      classId: 'class-1',
      resourceId: 'resource-1',
      organizationId: 'forged-org',
      assignedBy: 'forged-user',
      isActive: false,
      role: 'ADMIN',
      isAdmin: true,
    };

    await createClassResourceAssignment('session-admin', input);

    expect(calls).toContainEqual({
      table: 'resources',
      method: 'select',
      args: ['id,organization_id,is_archived,is_deleted'],
    });
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    const insert = calls.find((call) => call.method === 'insert');
    expect(insert?.args[0]).toMatchObject({
      organization_id: 'org-1',
      assigned_by: 'admin-1',
      is_active: true,
      class_id: 'class-1',
      resource_id: 'resource-1',
    });
    expect(insert?.args[0]).not.toHaveProperty('organizationId');
    expect(insert?.args[0]).not.toHaveProperty('assignedBy');
    expect(insert?.args[0]).not.toHaveProperty('role');
    expect(insert?.args[0]).not.toHaveProperty('isAdmin');
  });

  it('logs allowed resource lookup error details while preserving the generic exception', async () => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    const allowedFields = {
      code: '42703',
      message: 'column resources.status does not exist',
      details: 'The requested column is unavailable.',
      hint: 'Check the resource table schema.',
      status: 400,
    };
    const sensitiveFields = {
      token: 'secret-token',
      cookie: 'secret-cookie',
      session: 'secret-session',
      requestBody: {password: 'secret-body-password'},
      serviceRoleKey: 'secret-service-role-key',
      password: 'secret-password',
      classId: 'secret-class-id',
      resourceId: 'secret-resource-id',
      organizationId: actor.organizationId,
      userId: actor.id,
      teacherId: 'teacher-profile-1',
      studentId: 'secret-student-id',
    };
    enqueue('resources', 'maybeSingle', {
      data: null,
      error: {...allowedFields, ...sensitiveFields},
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(createClassResourceAssignment('secret-session', {
        classId: 'class-1',
        resourceId: 'resource-1',
      })).rejects.toEqual(new Error('Resource lookup failed.'));
      expect(logSpy.mock.calls[0]).toEqual([
        'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
        {
          event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
          stage: 'resource_lookup',
          ...allowedFields,
        },
      ]);
      expect(logSpy.mock.calls[1]).toEqual([
        'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
        {
          event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
          stage: 'resource_lookup',
          message: 'Resource lookup failed.',
        },
      ]);
      const logged = JSON.stringify(logSpy.mock.calls);
      for (const value of Object.values(sensitiveFields)) {
        expect(logged).not.toContain(typeof value === 'string' ? value : JSON.stringify(value));
      }
    } finally {
      logSpy.mockRestore();
    }
  });

  it('logs allowed assignment insert error details while preserving the generic exception', async () => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });
    const allowedFields = {
      code: '23503',
      message: 'insert or update violates foreign key constraint',
      details: 'The referenced row is unavailable.',
      hint: 'Check the referenced record.',
      status: 409,
    };
    const sensitiveFields = {
      token: 'secret-token',
      cookie: 'secret-cookie',
      session: 'secret-session',
      requestBody: {password: 'secret-body-password'},
      serviceRoleKey: 'secret-service-role-key',
      password: 'secret-password',
      classId: 'secret-class-id',
      resourceId: 'secret-resource-id',
      organizationId: actor.organizationId,
      userId: actor.id,
      teacherId: 'teacher-profile-1',
      studentId: 'secret-student-id',
    };
    enqueue('class_resource_assignments', 'single', {
      data: null,
      error: {...allowedFields, ...sensitiveFields},
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(createClassResourceAssignment('secret-session', {
        classId: 'class-1',
        resourceId: 'resource-1',
      })).rejects.toEqual(new Error('Class resource assignment create failed.'));
      expect(logSpy.mock.calls[0]).toEqual([
        'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
        {
          event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
          stage: 'assignment_insert',
          ...allowedFields,
        },
      ]);
      expect(logSpy.mock.calls[1]).toEqual([
        'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
        {
          event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
          stage: 'assignment_insert',
          message: 'Class resource assignment create failed.',
        },
      ]);
      const logged = JSON.stringify(logSpy.mock.calls);
      for (const value of Object.values(sensitiveFields)) {
        expect(logged).not.toContain(typeof value === 'string' ? value : JSON.stringify(value));
      }
    } finally {
      logSpy.mockRestore();
    }
  });

  it.each([
    {is_archived: true, is_deleted: false},
    {is_archived: false, is_deleted: true},
  ])('rejects archived or deleted resources ($is_archived, $is_deleted)', async (flags) => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', ...flags},
      error: null,
    });

    await expect(createClassResourceAssignment('session-admin', {
      classId: 'class-1',
      resourceId: 'resource-1',
    })).rejects.toThrow('Inactive or deleted resources cannot be assigned.');
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('rejects TEACHER create attempts using the shared ADMIN actor guard', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));

    await expect(createClassResourceAssignment('teacher-session', {
      classId: 'class-1',
      resourceId: 'resource-1',
    })).rejects.toThrow('ADMIN role required.');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('rejects TEACHER deactivation attempts using the shared ADMIN actor guard', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));

    await expect(deactivateClassResourceAssignment('teacher-session', 'cra-1'))
      .rejects.toThrow('ADMIN role required.');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('rejects a class from another organization before inserting', async () => {
    enqueue('classes', 'maybeSingle', {data: null, error: null});

    await expect(createClassResourceAssignment('session-admin', {
      classId: 'foreign-class',
      resourceId: 'resource-1',
    })).rejects.toThrow('Class was not found');
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({
      table: 'classes',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('rejects a resource from another organization before inserting', async () => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {data: null, error: null});

    await expect(createClassResourceAssignment('session-admin', {
      classId: 'class-1',
      resourceId: 'foreign-resource',
    })).rejects.toThrow('Resource was not found');
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({
      table: 'resources',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('deactivates an active assignment within the ADMIN organization without deleting it', async () => {
    enqueue('class_resource_assignments', 'maybeSingle', {
      data: assignmentRow({is_active: false}),
      error: null,
    });

    await expect(deactivateClassResourceAssignment('session-admin', 'cra-1'))
      .resolves.toMatchObject({id: 'cra-1', isActive: false});
    expect(calls.find((call) => call.method === 'update')?.args[0]).toMatchObject({
      is_active: false,
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['is_active', true],
    });
    expect(calls.some((call) => call.method === 'delete')).toBe(false);
  });

  it('does not update an assignment outside the ADMIN organization', async () => {
    enqueue('class_resource_assignments', 'maybeSingle', {data: null, error: null});

    await expect(deactivateClassResourceAssignment('session-admin', 'foreign-assignment'))
      .rejects.toThrow('was not found in the ADMIN');
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['id', 'foreign-assignment'],
    });
    expect(calls).toContainEqual({
      table: 'class_resource_assignments',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(calls.some((call) => call.method === 'delete')).toBe(false);
  });

  it('reports duplicate active assignments as a clear safe error', async () => {
    enqueue('classes', 'maybeSingle', {
      data: {id: 'class-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', is_archived: false, is_deleted: false},
      error: null,
    });
    enqueue('class_resource_assignments', 'single', {
      data: null,
      error: {code: '23505', message: 'duplicate key'},
    });

    await expect(createClassResourceAssignment('session-admin', {
      classId: 'class-1',
      resourceId: 'resource-1',
    })).rejects.toThrow('An active assignment already exists');
  });
});
