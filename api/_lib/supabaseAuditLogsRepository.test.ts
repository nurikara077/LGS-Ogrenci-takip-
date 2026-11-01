import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  db,
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  getSupabaseDailyTaskMock,
  state,
} = vi.hoisted(() => ({
  db: {} as Record<string, Array<Record<string, unknown>>>,
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  getSupabaseDailyTaskMock: vi.fn(),
  state: {
    failedTable: '',
    insertedAuditRow: undefined as Record<string, unknown> | undefined,
  },
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: requireSupabaseActorMock}));
vi.mock('./supabaseDailyTasksRepository.js', () => ({getSupabaseDailyTask: getSupabaseDailyTaskMock}));

import {
  appendSupabaseAuditLog,
  getSupabaseAuditLog,
  listSupabaseAuditLogs,
} from './supabaseAuditLogsRepository.js';

type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';

class Query {
  private operation: 'select' | 'insert' = 'select';
  private payload: Record<string, unknown> = {};
  private filters: Array<(row: Record<string, unknown>) => boolean> = [];
  private start = 0;
  private end = Number.MAX_SAFE_INTEGER;

  constructor(private readonly table: string) {}

  select() { return this; }

  insert(payload: Record<string, unknown>) {
    this.operation = 'insert';
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  order() { return this; }

  range(start: number, end: number) {
    this.start = start;
    this.end = end;
    return this;
  }

  private execute(): {data: unknown; error: null | {message: string}} {
    if (state.failedTable === this.table) {
      return {data: null, error: {message: 'database error'}};
    }
    const rows = db[this.table] ?? (db[this.table] = []);
    if (this.operation === 'insert') {
      state.insertedAuditRow = {...this.payload};
      const inserted = auditRow({
        ...this.payload,
        id: '11111111-1111-4111-8111-111111111111',
        created_at: '2026-10-03T17:00:00.000Z',
      });
      rows.push(inserted);
      return {data: inserted, error: null};
    }
    const matches = rows.filter((row) => this.filters.every((filter) => filter(row)));
    return {data: matches.slice(this.start, this.end + 1), error: null};
  }

  async maybeSingle() {
    const result = this.execute();
    if (result.error) return {data: null, error: result.error};
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  async single() {
    const result = this.execute();
    if (result.error) return {data: null, error: result.error};
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  then(
    resolve: (value: {data: unknown; error: null | {message: string}}) => unknown,
    reject?: (reason: unknown) => unknown,
  ) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'admin-user',
    organization_id: 'org-1',
    display_name: 'Admin User',
    role: 'ADMIN',
    is_active: true,
    ...overrides,
  };
}

function auditRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'audit-1',
    organization_id: 'org-1',
    user_id: 'admin-user',
    action: 'RESOURCE_CREATED',
    entity_type: 'RESOURCE',
    entity_id: 'resource-string-id',
    payload: {
      actorName: 'Admin User',
      actorRole: 'ADMIN',
      newValue: {title: 'Kaynak'},
      note: 'Kaynak eklendi.',
    },
    created_at: '2026-10-03T16:00:00.000Z',
    ...overrides,
  };
}

function setActor(role: Role, id: string, organizationId = 'org-1') {
  requireSupabaseActorMock.mockResolvedValue({id, organizationId, role, isActive: true});
}

describe('Supabase audit logs repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(db).forEach((key) => delete db[key]);
    state.failedTable = '';
    state.insertedAuditRow = undefined;
    getSupabaseServerClientMock.mockReturnValue({
      from: vi.fn((table: string) => new Query(table)),
    });
    getSupabaseDailyTaskMock.mockResolvedValue({id: 'task-1'});
    setActor('ADMIN', 'admin-user');
    db.users = [userRow()];
  });

  it('returns all and only the ADMIN organization logs with DTO mapping', async () => {
    db.audit_logs = [
      auditRow(),
      auditRow({id: 'audit-other-user', user_id: 'teacher-user'}),
      auditRow({id: 'audit-foreign', organization_id: 'org-2'}),
    ];

    await expect(listSupabaseAuditLogs('admin-user')).resolves.toEqual([
      {
        id: 'audit-1',
        actorId: 'admin-user',
        actorName: 'Admin User',
        actorRole: 'ADMIN',
        action: 'RESOURCE_CREATED',
        targetType: 'RESOURCE',
        targetId: 'resource-string-id',
        timestamp: '2026-10-03T16:00:00.000Z',
        newValue: {title: 'Kaynak'},
        note: 'Kaynak eklendi.',
      },
      expect.objectContaining({id: 'audit-other-user', actorId: 'teacher-user'}),
    ]);
  });

  it('returns only the authenticated TEACHER own actor logs in their organization', async () => {
    setActor('TEACHER', 'teacher-user');
    db.audit_logs = [
      auditRow({
        id: 'audit-own',
        user_id: 'teacher-user',
        payload: {actorName: 'Teacher User', actorRole: 'TEACHER'},
      }),
      auditRow({id: 'audit-other-teacher', user_id: 'teacher-other'}),
      auditRow({id: 'audit-foreign', organization_id: 'org-2', user_id: 'teacher-user'}),
    ];

    await expect(listSupabaseAuditLogs('teacher-user')).resolves.toEqual([
      expect.objectContaining({id: 'audit-own', actorId: 'teacher-user'}),
    ]);
    await expect(getSupabaseAuditLog('teacher-user', 'audit-other-teacher')).resolves.toBeNull();
  });

  it('returns no audit logs to a STUDENT without querying the table', async () => {
    setActor('STUDENT', 'student-user');
    db.audit_logs = [auditRow({user_id: 'student-user'})];

    await expect(listSupabaseAuditLogs('student-user')).resolves.toEqual([]);
    await expect(getSupabaseAuditLog('student-user', 'audit-1')).resolves.toBeNull();
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('keeps empty results empty and surfaces Supabase read failures', async () => {
    db.audit_logs = [];
    await expect(listSupabaseAuditLogs('admin-user')).resolves.toEqual([]);

    state.failedTable = 'audit_logs';
    await expect(listSupabaseAuditLogs('admin-user')).rejects.toThrow('Audit logs read failed.');
  });

  it.each([
    ['ADMIN', 'admin-user', 'Admin User'],
    ['TEACHER', 'teacher-user', 'Teacher User'],
  ] as const)('appends for %s with every identity field derived server-side', async (role, actorId, displayName) => {
    setActor(role, actorId);
    db.users = [userRow({id: actorId, display_name: displayName, role})];

    const result = await appendSupabaseAuditLog(actorId, {
      id: 'forged-id',
      organization_id: 'forged-org',
      user_id: 'forged-user',
      actorId: 'forged-actor',
      actorName: 'Forged Name',
      actorRole: 'STUDENT',
      timestamp: '1999-01-01T00:00:00.000Z',
      created_at: '1999-01-01T00:00:00.000Z',
      action: ' TASK_REVISED ',
      targetType: ' DAILY_TASK ',
      targetId: ' task-arbitrary-string ',
      previousValue: {description: 'Old'},
      newValue: {description: 'New'},
      note: ' Changed ',
    });

    expect(state.insertedAuditRow).toEqual({
      organization_id: 'org-1',
      user_id: actorId,
      action: 'TASK_REVISED',
      entity_type: 'DAILY_TASK',
      entity_id: 'task-arbitrary-string',
      payload: {
        actorName: displayName,
        actorRole: role,
        previousValue: {description: 'Old'},
        newValue: {description: 'New'},
        note: 'Changed',
      },
    });
    expect(getSupabaseDailyTaskMock).toHaveBeenCalledWith(actorId, 'task-arbitrary-string');
    expect(result).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      actorId,
      actorName: displayName,
      actorRole: role,
      timestamp: '2026-10-03T17:00:00.000Z',
    });
  });

  it('rejects STUDENT appends before actor profile or audit table access', async () => {
    setActor('STUDENT', 'student-user');

    await expect(appendSupabaseAuditLog('student-user', {
      action: 'TASK_COMPLETED',
      targetType: 'DAILY_TASK',
      targetId: 'task-1',
    })).rejects.toMatchObject({status: 403});
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('accepts a TEACHER task approval undo audit event', async () => {
    setActor('TEACHER', 'teacher-user');
    db.users = [userRow({
      id: 'teacher-user',
      display_name: 'Teacher User',
      role: 'TEACHER',
    })];

    await expect(appendSupabaseAuditLog('teacher-user', {
      action: 'TASK_APPROVAL_REVOKED',
      targetType: 'DAILY_TASK',
      targetId: 'task-1',
      previousValue: {verificationStatus: 'VERIFIED'},
      newValue: {verificationStatus: 'PENDING'},
    })).resolves.toMatchObject({
      action: 'TASK_APPROVAL_REVOKED',
      targetType: 'DAILY_TASK',
      targetId: 'task-1',
      previousValue: {verificationStatus: 'VERIFIED'},
      newValue: {verificationStatus: 'PENDING'},
      actorId: 'teacher-user',
    });
    expect(getSupabaseDailyTaskMock).toHaveBeenCalledWith('teacher-user', 'task-1');
  });

  it('rejects task audit events outside the authenticated actor scope before insertion', async () => {
    setActor('TEACHER', 'teacher-user');
    db.users = [userRow({
      id: 'teacher-user',
      display_name: 'Teacher User',
      role: 'TEACHER',
    })];
    getSupabaseDailyTaskMock.mockRejectedValue(new Error('Task was not found in the active user scope.'));

    await expect(appendSupabaseAuditLog('teacher-user', {
      action: 'TASK_VERIFIED',
      targetType: 'DAILY_TASK',
      targetId: 'another-teachers-task',
      previousValue: {verificationStatus: 'PENDING'},
      newValue: {verificationStatus: 'VERIFIED'},
    })).rejects.toThrow('Task was not found in the active user scope.');

    expect(state.insertedAuditRow).toBeUndefined();
  });

  it.each([
    [{targetType: 'RESOURCE', targetId: 'resource-1'}, 'action is required.'],
    [{action: 'RESOURCE_CREATED', targetId: 'resource-1'}, 'targetType is required.'],
    [{action: 'RESOURCE_CREATED', targetType: 'RESOURCE'}, 'targetId is required.'],
    [{action: 'RESOURCE_CREATED', targetType: 'RESOURCE', targetId: 'resource-1', note: 123}, 'note must be a string.'],
    [{action: 'FORGED_ACTION', targetType: 'RESOURCE', targetId: 'resource-1'}, 'Unsupported audit action or target type.'],
    [{action: 'RESOURCE_CREATED', targetType: 'DAILY_TASK', targetId: 'resource-1'}, 'Unsupported audit action or target type.'],
  ])('rejects malformed event content', async (input, message) => {
    await expect(appendSupabaseAuditLog('admin-user', input)).rejects.toThrow(message);
  });

  it('rejects non-task TEACHER events', async () => {
    setActor('TEACHER', 'teacher-user');
    await expect(appendSupabaseAuditLog('teacher-user', {
      action: 'RESOURCE_CREATED',
      targetType: 'RESOURCE',
      targetId: 'resource-1',
    })).rejects.toMatchObject({status: 403});
  });

  it('surfaces actor lookup and audit insert failures explicitly', async () => {
    state.failedTable = 'users';
    await expect(appendSupabaseAuditLog('admin-user', {
      action: 'RESOURCE_CREATED',
      targetType: 'RESOURCE',
      targetId: 'resource-1',
    })).rejects.toThrow('Audit actor lookup failed.');

    state.failedTable = 'audit_logs';
    await expect(appendSupabaseAuditLog('admin-user', {
      action: 'RESOURCE_CREATED',
      targetType: 'RESOURCE',
      targetId: 'resource-1',
    })).rejects.toThrow('Audit log append failed.');
  });
});
