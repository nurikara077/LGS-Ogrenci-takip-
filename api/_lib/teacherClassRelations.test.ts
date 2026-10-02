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

function enqueueCreateLookups(teacherId = 'teacher-profile-1', classId = 'class-1'): void {
  enqueue('teachers', 'maybeSingle', {
    data: {
      id: teacherId,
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
  enqueue('classes', 'maybeSingle', {data: {id: classId, organization_id: 'org-1', is_active: true}, error: null});
}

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
    enqueue('teacher_class_relations', 'await', {data: [], error: null});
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

  it('rejects a teacher account lookup that does not match the profile user id', async () => {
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
      data: {id: 'different-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).rejects.toThrow('Active teacher was not found in the ADMIN organization.');
    expect(fromMock).toHaveBeenCalledTimes(2);
  });

  it('blocks a server-side duplicate before INSERT even when the client has stale state', async () => {
    enqueueCreateLookups();
    enqueue('teacher_class_relations', 'await', {data: [relationRow()], error: null});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).rejects.toThrow('Teacher is already assigned to this class for this subject.');

    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'eq',
      args: ['organization_id', 'org-1'],
    });
  });

  it('safely reactivates a matching inactive relation and verifies its read-back', async () => {
    const inactive = relationRow({is_active: false});
    const active = relationRow({is_active: true});
    enqueueCreateLookups();
    enqueue('teacher_class_relations', 'await', {data: [inactive], error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: active, error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: active, error: null});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).resolves.toMatchObject({id: 'tcr-1', isActive: true});

    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual({
      table: 'teacher_class_relations',
      method: 'eq',
      args: ['is_active', false],
    });
  });

  it.each([
    ['different teacher', 'teacher-profile-2', 'class-1'],
    ['different class', 'teacher-profile-1', 'class-2'],
  ])('allows a %s to receive the same subject assignment', async (_label, teacherId, classId) => {
    enqueueCreateLookups(teacherId, classId);
    enqueue('teacher_class_relations', 'await', {data: [], error: null});
    enqueue('teacher_class_relations', 'single', {
      data: relationRow({teacher_id: teacherId, class_id: classId}),
      error: null,
    });
    enqueue('teacher_class_relations', 'maybeSingle', {
      data: relationRow({teacher_id: teacherId, class_id: classId}),
      error: null,
    });

    await expect(createTeacherClassRelation('admin-session', {
      teacherId,
      classId,
      subjectId: 'subject-1',
    })).resolves.toMatchObject({teacherId, classId});
  });

  it('preserves duplicate-key error handling when the database rejects the INSERT', async () => {
    enqueueCreateLookups();
    enqueue('teacher_class_relations', 'await', {data: [], error: null});
    enqueue('teacher_class_relations', 'single', {data: null, error: {code: '23505'}});
    enqueue('teacher_class_relations', 'await', {data: [], error: null});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).rejects.toThrow('Teacher is already assigned to this class and subject.');
  });

  it('maps a unique-conflict on reactivation to the duplicate-assignment error', async () => {
    enqueueCreateLookups();
    enqueue('teacher_class_relations', 'await', {data: [relationRow({is_active: false})], error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: null, error: {code: '23505'}});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).rejects.toThrow('Teacher is already assigned to this class for this subject.');
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it.each([['newest first', true], ['oldest first', false]])('reactivates the oldest inactive history row deterministically (%s)', async (_label, newestFirst) => {
    const newer = relationRow({id: 'tcr-newer', is_active: false, created_at: '2026-09-28T10:00:00.000Z'});
    const older = relationRow({id: 'tcr-older', is_active: false, created_at: '2026-09-20T10:00:00.000Z'});
    enqueueCreateLookups();
    enqueue('teacher_class_relations', 'await', {data: newestFirst ? [newer, older] : [older, newer], error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: {...older, is_active: true}, error: null});
    enqueue('teacher_class_relations', 'maybeSingle', {data: {...older, is_active: true}, error: null});

    await expect(createTeacherClassRelation('admin-session', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    })).resolves.toMatchObject({id: 'tcr-older', isActive: true});
    expect(calls).toContainEqual({table: 'teacher_class_relations', method: 'eq', args: ['id', 'tcr-older']});
  });

  describe('unique-conflict (23505) race on INSERT', () => {
    const createInput = {teacherId: 'teacher-profile-1', classId: 'class-1', subjectId: 'subject-1'};
    const enqueueRace = (winnerResult: unknown) => {
      enqueueCreateLookups();
      enqueue('teacher_class_relations', 'await', {data: [], error: null});
      enqueue('teacher_class_relations', 'single', {data: null, error: {code: '23505'}});
      enqueue('teacher_class_relations', 'await', winnerResult);
    };

    it('returns the winning active relation idempotently when the unique index rejects the INSERT', async () => {
      enqueueRace({data: [relationRow({id: 'tcr-winner'})], error: null});

      await expect(createTeacherClassRelation('admin-session', createInput))
        .resolves.toEqual({
          id: 'tcr-winner', teacherId: 'teacher-profile-1', classId: 'class-1', subjectId: 'subject-1',
          organizationId: 'org-1', isActive: true, createdAt: '2026-09-26T10:00:00.000Z',
        });

      for (const filter of [
        ['organization_id', 'org-1'], ['teacher_id', 'teacher-profile-1'], ['class_id', 'class-1'],
        ['subject_id', 'subject-1'], ['is_active', true],
      ]) {
        expect(calls).toContainEqual({table: 'teacher_class_relations', method: 'eq', args: filter});
      }
      expect(calls.filter((call) => call.method === 'insert')).toHaveLength(1);
    });

    it('fails when no winning relation can be found after the conflict', async () => {
      enqueueRace({data: [], error: null});
      await expect(createTeacherClassRelation('admin-session', createInput))
        .rejects.toThrow('Teacher is already assigned to this class and subject.');
    });

    it('does not treat several active rows as an unambiguous winner', async () => {
      enqueueRace({data: [relationRow({id: 'a'}), relationRow({id: 'b'})], error: null});
      await expect(createTeacherClassRelation('admin-session', createInput))
        .rejects.toThrow('Teacher is already assigned to this class and subject.');
    });

    it('surfaces a failing winner lookup instead of reporting success', async () => {
      enqueueRace({data: null, error: {code: 'XX000'}});
      await expect(createTeacherClassRelation('admin-session', createInput))
        .rejects.toThrow('Teacher class relation lookup failed.');
    });

    it.each([
      ['organization', {organization_id: 'org-2'}],
      ['teacher', {teacher_id: 'teacher-profile-2'}],
      ['class', {class_id: 'class-2'}],
      ['subject', {subject_id: 'subject-2'}],
      ['inactive', {is_active: false}],
      ['missing id', {id: undefined}],
      ['own generated id (primary-key conflict)', {id: 'tcr-1'}],
    ])('rejects a conflicting row with the wrong %s', async (_label, overrides) => {
      enqueueRace({data: [relationRow({id: 'tcr-winner', ...overrides})], error: null});
      await expect(createTeacherClassRelation('admin-session', createInput))
        .rejects.toThrow('Teacher is already assigned to this class and subject.');
    });

    it.each(['23503', '23502', '42501', 'XX000'])('keeps non-23505 database error %s as a create failure without re-reading', async (code) => {
      enqueueCreateLookups();
      enqueue('teacher_class_relations', 'await', {data: [], error: null});
      enqueue('teacher_class_relations', 'single', {data: null, error: {code}});

      await expect(createTeacherClassRelation('admin-session', createInput))
        .rejects.toThrow('Teacher class relation create failed.');
      expect(calls).not.toContainEqual({table: 'teacher_class_relations', method: 'eq', args: ['is_active', true]});
    });
  });

  it('physically deletes a tenant-validated relation for ADMIN', async () => {    enqueue('teacher_class_relations', 'maybeSingle', {data: relationRow(), error: null});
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
    enqueue('teacher_class_relations', 'await', {data: [], error: null});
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
