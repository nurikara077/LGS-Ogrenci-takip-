import {beforeEach, describe, expect, it, vi} from 'vitest';

const {actorMock, adminActorMock, client, queries, results} = vi.hoisted(() => {
  const queries = new Map<string, ReturnType<typeof createQuery>>();
  const results = new Map<string, unknown[]>();
  function nextResult(table: string, method: string) {
    const key = `${table}:${method}`;
    const queue = results.get(key) ?? [];
    if (queue.length === 0) throw new Error(`No result queued for ${key}.`);
    return queue.shift();
  }
  function createQuery(table: string) {
    const query = {
      calls: [] as Array<{method: string; args: unknown[]}>,
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      range: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      maybeSingle: vi.fn(() => nextResult(table, 'maybeSingle')),
      single: vi.fn(() => nextResult(table, 'single')),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(nextResult(table, 'await')).then(resolve, reject),
    };
    for (const method of ['select', 'eq', 'in', 'order', 'limit', 'range', 'insert', 'update', 'delete'] as const) {
      query[method].mockImplementation((...args: unknown[]) => {
        query.calls.push({method, args});
        return query;
      });
    }
    return query;
  }
  const actorMock = vi.fn();
  const adminActorMock = vi.fn();
  const client = {
    from: vi.fn((table: string) => {
      if (!queries.has(table)) queries.set(table, createQuery(table));
      return queries.get(table);
    }),
  };
  return {actorMock, adminActorMock, client, queries, results};
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: actorMock,
  requireSupabaseAdminActor: adminActorMock,
}));

import {
  assignTeacherResource,
  deactivateTeacherResourceAssignment,
  getTeacherResourceAssignment,
  listTeacherResourceAssignments,
} from './supabaseTeacherResourceAssignments.js';

const admin = {id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true} as const;
const teacherActor = {id: 'teacher-user-1', organizationId: 'org-1', role: 'TEACHER', isActive: true} as const;
const studentActor = {id: 'student-user-1', organizationId: 'org-1', role: 'STUDENT', isActive: true} as const;

function enqueue(table: string, method: string, result: unknown): void {
  const key = `${table}:${method}`;
  results.set(key, [...(results.get(key) ?? []), result]);
}

function query(table: string) {
  return queries.get(table)!;
}

function assignmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tr-1',
    organization_id: 'org-1',
    teacher_id: 'teacher-1',
    resource_id: 'resource-1',
    assigned_by: 'admin-1',
    is_active: true,
    assigned_at: '2026-10-01T08:00:00.000Z',
    created_at: '2026-10-01T08:00:00.000Z',
    updated_at: '2026-10-01T08:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  queries.clear();
  results.clear();
  actorMock.mockResolvedValue(admin);
  adminActorMock.mockResolvedValue(admin);
});

describe('Supabase teacher resource assignments', () => {
  it('lists all tenant assignments, including inactive and nullable assigners', async () => {
    enqueue('teacher_resource_assignments', 'await', {
      data: [assignmentRow({assigned_by: null, is_active: false})],
      error: null,
    });

    await expect(listTeacherResourceAssignments('admin-1')).resolves.toMatchObject([{
      id: 'tr-1',
      organizationId: 'org-1',
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
      assignedBy: null,
      isActive: false,
    }]);
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(query('teacher_resource_assignments').calls.some((call) =>
      call.method === 'eq' && call.args[0] === 'is_active'
    )).toBe(false);
  });

  it('limits teacher reads to that authenticated teacher and organization', async () => {
    actorMock.mockResolvedValue(teacherActor);
    enqueue('teachers', 'await', {data: [{id: 'teacher-1'}], error: null});
    enqueue('teacher_resource_assignments', 'await', {
      data: [assignmentRow({is_active: false})],
      error: null,
    });

    await expect(listTeacherResourceAssignments('teacher-user-1')).resolves.toMatchObject([
      {teacherId: 'teacher-1', isActive: false},
    ]);
    expect(query('teachers').calls).toContainEqual({method: 'eq', args: ['organization_id', 'org-1']});
    expect(query('teachers').calls).toContainEqual({method: 'eq', args: ['user_id', 'teacher-user-1']});
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'in',
      args: ['teacher_id', ['teacher-1']],
    });
  });

  it('returns no assignments to students', async () => {
    actorMock.mockResolvedValue(studentActor);
    await expect(listTeacherResourceAssignments('student-user-1')).resolves.toEqual([]);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('creates a scoped assignment with server-owned attribution and generated text id', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', organization_id: 'org-1', branch_subject_id: 'math', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', subject_id: 'math', is_archived: false, is_deleted: false},
      error: null,
    });
    enqueue('teacher_resource_assignments', 'maybeSingle', {data: null, error: null});
    enqueue('teacher_resource_assignments', 'single', {data: assignmentRow(), error: null});

    await expect(assignTeacherResource('admin-1', {
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
    })).resolves.toMatchObject({id: 'tr-1', assignedBy: 'admin-1', isActive: true});

    const inserted = query('teacher_resource_assignments').calls.find((call) => call.method === 'insert')?.args[0] as Record<string, unknown>;
    expect(inserted).toMatchObject({
      organization_id: 'org-1',
      teacher_id: 'teacher-1',
      resource_id: 'resource-1',
      assigned_by: 'admin-1',
      is_active: true,
    });
    expect(inserted.id).toEqual(expect.stringMatching(/^tr-[0-9a-f-]{36}$/i));
    expect(query('teacher_resource_assignments').calls.some((call) => call.method === 'upsert')).toBe(false);
  });

  it('reactivates the first existing pair instead of relying on a unique constraint', async () => {
    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', organization_id: 'org-1', branch_subject_id: null, is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', subject_id: 'math', is_archived: false, is_deleted: false},
      error: null,
    });
    enqueue('teacher_resource_assignments', 'maybeSingle', {
      data: assignmentRow({assigned_by: null, is_active: false}),
      error: null,
    });
    enqueue('teacher_resource_assignments', 'single', {
      data: assignmentRow({assigned_by: 'admin-1', is_active: true}),
      error: null,
    });

    await assignTeacherResource('admin-1', {teacherId: 'teacher-1', resourceId: 'resource-1'});

    expect(query('teacher_resource_assignments').calls).not.toContainEqual(
      expect.objectContaining({method: 'insert'}),
    );
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'eq',
      args: ['id', 'tr-1'],
    });
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('rejects cross-tenant, inactive, and wrong-subject targets', async () => {
    enqueue('teachers', 'maybeSingle', {data: null, error: null});
    await expect(assignTeacherResource('admin-1', {
      teacherId: 'foreign-teacher',
      resourceId: 'resource-1',
    })).rejects.toThrow("Teacher was not found in the ADMIN's organization.");

    enqueue('teachers', 'maybeSingle', {
      data: {id: 'teacher-1', organization_id: 'org-1', branch_subject_id: 'math', is_active: true},
      error: null,
    });
    enqueue('resources', 'maybeSingle', {
      data: {id: 'resource-1', organization_id: 'org-1', subject_id: 'science', is_archived: false, is_deleted: false},
      error: null,
    });
    await expect(assignTeacherResource('admin-1', {
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
    })).rejects.toThrow('A resource can only be assigned to a teacher in its subject.');
  });

  it('rejects non-admin writes and malformed identifiers', async () => {
    adminActorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(assignTeacherResource('teacher-user-1', {
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
    })).rejects.toThrow('ADMIN role required.');
    await expect(assignTeacherResource('admin-1', {
      teacherId: ' ',
      resourceId: 'resource-1',
    })).rejects.toThrow('teacherId is required.');
  });

  it('deactivates only an active assignment in the admin organization', async () => {
    enqueue('teacher_resource_assignments', 'maybeSingle', {
      data: assignmentRow({is_active: false}),
      error: null,
    });
    await expect(deactivateTeacherResourceAssignment('admin-1', 'tr-1')).resolves.toMatchObject({
      id: 'tr-1',
      isActive: false,
    });
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
    expect(query('teacher_resource_assignments').calls).toContainEqual({
      method: 'eq',
      args: ['is_active', true],
    });
  });

  it('scopes direct reads and surfaces read errors', async () => {
    enqueue('teacher_resource_assignments', 'await', {
      data: [assignmentRow({id: 'tr-1'}), assignmentRow({id: 'tr-other'})],
      error: null,
    });
    await expect(getTeacherResourceAssignment('admin-1', 'tr-1')).resolves.toMatchObject({id: 'tr-1'});

    enqueue('teacher_resource_assignments', 'await', {data: null, error: {code: 'XX000'}});
    await expect(listTeacherResourceAssignments('admin-1')).rejects.toThrow('Teacher resource assignments read failed.');
  });
});
