import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {client, sessionUserId, requireAdmin, calls, actorRow, teacherLinks, userLinks} = vi.hoisted(() => ({
  client: {from: vi.fn()},
  sessionUserId: vi.fn(),
  requireAdmin: vi.fn(),
  calls: [] as Array<{table: string; method: string; args: unknown[]}>,
  teacherLinks: {current: Array<{user_id: string | null; organization_id: string}>},
  userLinks: {current: Array<{id: string; organization_id: string; role: string}>},
  actorRow: {current: [
    {
      id: 'supabase-user-1',
      organization_id: 'private-org-id',
      role: 'INSTITUTE_ADMIN',
      is_active: true,
      email: 'private@example.test',
      password_hash: 'private-hash',
      externalId: 'different-external-id',
      legacy_id: 'admin-user',
      user_id: 'different-legacy-id',
    },
    {
      id: 'supabase-user-2',
      organization_id: 'private-org-id',
      role: 'INSTITUTE_ADMIN',
      is_active: true,
      email: 'another-private@example.test',
      password_hash: 'another-private-hash',
      externalId: 'admin-user',
      legacy_id: 'different-legacy-id',
      user_id: 'admin-user',
    },
  ] as Array<Record<string, unknown>>},
}));
vi.mock('../../api/_lib/session.js', () => ({sessionUserId}));
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {...actual, findMustChangePasswordByUserId: async () => false};
});
vi.mock('../../api/_lib/supabaseActor.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseActor.js')>();
  return {...actual, requireSupabaseAdminActor: requireAdmin};
});
vi.mock('../../api/_lib/supabase.js', () => ({getSupabaseServerClient: () => client}));
import handler from '../../api/sheets.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';

function response() {
  return {status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn()};
}

function queryFor(table: string) {
  let selection: unknown;
  let ordered = false;
  const filters: Array<[string, unknown]> = [];
  const query: Record<string, unknown> = {};
  query.select = (...args: unknown[]) => {
    calls.push({table, method: 'select', args});
    selection = args;
    return query;
  };
  query.eq = (...args: unknown[]) => {
    calls.push({table, method: 'eq', args});
    filters.push([String(args[0]), args[1]]);
    const options = Array.isArray(selection) ? selection[1] as {head?: boolean} | undefined : undefined;
    const selectedColumn = Array.isArray(selection) ? selection[0] : undefined;
    if (table === 'users' && !ordered && selectedColumn !== 'id' && options?.head) {
      const matchingRows = actorRow.current.filter((row) => filters.every(([column, value]) => row[column] === value));
      return Promise.resolve({data: null, count: matchingRows.length, error: null});
    }
    return query;
  };
  query.order = (...args: unknown[]) => {
    calls.push({table, method: 'order', args});
    ordered = true;
    return query;
  };
  query.range = async (...args: unknown[]) => {
    calls.push({table, method: 'range', args});
    const [start, end] = args as [number, number];
    const rows = table === 'teachers'
      ? teacherLinks.current.filter((row) => row.organization_id === 'org-admin')
      : [];
    return {data: rows.slice(start, end + 1), error: null};
  };
  query.in = async (...args: unknown[]) => {
    calls.push({table, method: 'in', args});
    const [column, values] = args as [string, string[]];
    const valueSet = new Set(values);
    const rows = table === 'users' && column === 'id'
      ? userLinks.current.filter((row) => valueSet.has(row.id))
      : [];
    return {data: rows, error: null};
  };
  query.or = (...args: unknown[]) => {
    calls.push({table, method: 'or', args});
    const options = Array.isArray(selection) ? selection[1] as {head?: boolean} | undefined : undefined;
    const selectedColumn = Array.isArray(selection) ? selection[0] : undefined;
    if (table === 'users' && !ordered && selectedColumn !== 'id' && options?.head) {
      const clauses = String(args[0]).split(',').map((clause) => {
        const [column, rawValue] = clause.split('.eq.');
        return [column, rawValue?.replace(/^"|"$/g, '')] as const;
      });
      const matchingRows = actorRow.current.filter((row) => clauses.some(([column, value]) => row[column ?? ''] === value));
      return Promise.resolve({data: null, count: matchingRows.length, error: null});
    }
    return query;
  };
  query.limit = async (...args: unknown[]) => {
    calls.push({table, method: 'limit', args});
    if (table === 'users' && !ordered) {
      return {data: actorRow.current.slice(0, 1), error: null};
    }
    const rows: Record<string, unknown>[] = {
      teachers: [{id: 'teacher-profile', organization_id: 'org-admin', user_id: 'user-1', branch_subject_id: 'subject-1'}],
      teacher_profiles: [{id: 'profile-1', user_id: 'user-1', branch_subject_id: 'subject-1', users: {organization_id: 'org-admin'}}],
      users: [{id: 'user-1', organization_id: 'org-admin', role: 'TEACHER', email: 'private@example.test', password_hash: 'not-for-response'}],
    }[table] ?? [];
    return {data: rows, error: null};
  };
  query.maybeSingle = async () => {
    calls.push({table, method: 'maybeSingle', args: []});
    return {data: actorRow.current[0] ?? null, error: null};
  };
  query.then = (resolve: (value: unknown) => unknown, reject: (reason?: unknown) => unknown) => {
    const options = Array.isArray(selection) ? selection[1] as {head?: boolean} | undefined : undefined;
    if (!options?.head) return Promise.resolve().then(resolve, reject);
    const filters = calls.filter((call) => call.table === table && call.method === 'eq');
    const tenantFilter = filters.find((call) => call.args[0] === 'organization_id' || call.args[0] === 'users.organization_id');
    const roleFilter = filters.find((call) => call.args[0] === 'role');
    const count = table === 'teachers' ? (tenantFilter?.args[1] === 'org-admin'
      ? teacherLinks.current.filter((row) => row.organization_id === 'org-admin').length : 0)
      : table === 'teacher_profiles' ? (tenantFilter?.args[1] === 'org-admin' ? 7 : 0)
        : tenantFilter?.args[1] === 'org-admin' && roleFilter?.args[1] === 'TEACHER'
          ? userLinks.current.filter((row) => row.organization_id === 'org-admin' && row.role === 'TEACHER').length : 0;
    return Promise.resolve({data: null, count, error: null}).then(resolve, reject);
  };
  return query;
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  sessionUserId.mockReturnValue('admin-user');
  actorRow.current = [
    {
      id: 'supabase-user-1', organization_id: 'private-org-id', role: 'INSTITUTE_ADMIN',
      is_active: true, email: 'private@example.test', password_hash: 'private-hash',
      externalId: 'different-external-id', legacy_id: 'admin-user', user_id: 'different-legacy-id',
    },
    {
      id: 'supabase-user-2', organization_id: 'private-org-id', role: 'INSTITUTE_ADMIN',
      is_active: true, email: 'another-private@example.test', password_hash: 'another-private-hash',
      externalId: 'admin-user', legacy_id: 'different-legacy-id', user_id: 'admin-user',
    },
  ];
  teacherLinks.current = Array.from({length: 7}, (_, index) => ({
    user_id: `teacher-user-${index + 1}`,
    organization_id: 'org-admin',
  }));
  userLinks.current = Array.from({length: 7}, (_, index) => ({
    id: `teacher-user-${index + 1}`,
    organization_id: 'org-admin',
    role: 'TEACHER',
  }));
  requireAdmin.mockResolvedValue({id: 'admin-user', organizationId: 'org-admin', role: 'ADMIN'});
  client.from.mockImplementation((table: string) => {
    calls.push({table, method: 'from', args: []});
    return queryFor(table);
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/sheets teacher schema diagnostic action', () => {
  it('rejects requests without an authenticated session', async () => {
    sessionUserId.mockReturnValue(undefined);
    const res = response();
    await handler({method: 'POST', body: {action: 'teacherSchemaDiagnostic'}}, res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(client.from).not.toHaveBeenCalled();
  });

  describe('/api/sheets actor diagnostic action', () => {
    it('requires a valid signed session before querying Supabase', async () => {
      sessionUserId.mockReturnValue(undefined);
      const res = response();
      await handler({method: 'POST', body: {action: 'actorDiagnostic'}}, res);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(client.from).not.toHaveBeenCalled();
    });

    it('uses only the session ID, returns authorization fields only, and performs reads only', async () => {
      const res = response();
      await handler({
        method: 'POST',
        body: {
          action: 'actorDiagnostic',
          userId: 'forged-user',
          role: 'ADMIN',
          organizationId: 'forged-organization',
        },
      }, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        columns: ['email', 'externalId', 'id', 'is_active', 'legacy_id', 'organization_id', 'password_hash', 'role', 'user_id'],
        idColumnPresent: true,
        alternateIdColumns: ['externalId', 'legacy_id', 'user_id'],
        sessionIdMatched: true,
        matchedColumns: ['externalId', 'legacy_id', 'user_id'],
        matchingRowCount: 2,
      });
      expect(client.from).toHaveBeenCalledWith('users');
      expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['externalId', 'admin-user']});
      expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['legacy_id', 'admin-user']});
      expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['user_id', 'admin-user']});
      expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('private-org-id');
      expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('admin-user');
      expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('private@example.test');
      expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('private-hash');
      expect(calls.every((call) => !['insert', 'update', 'delete', 'upsert'].includes(call.method))).toBe(true);
    });

    it('reports no alternative ID match without revealing row values', async () => {
      sessionUserId.mockReturnValue('no-match');
      const res = response();
      await handler({method: 'POST', body: {action: 'actorDiagnostic'}}, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        idColumnPresent: true,
        alternateIdColumns: ['externalId', 'legacy_id', 'user_id'],
        sessionIdMatched: false,
        matchedColumns: [],
        matchingRowCount: 0,
      }));
    });

    it('reports when users has no id column but an alternate identity field matches', async () => {
      actorRow.current = [{legacyId: 'admin-user', email: 'private@example.test'}];
      const res = response();
      await handler({method: 'POST', body: {action: 'actorDiagnostic'}}, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        columns: ['email', 'legacyId'],
        idColumnPresent: false,
        alternateIdColumns: ['legacyId'],
        sessionIdMatched: true,
        matchedColumns: ['legacyId'],
        matchingRowCount: 1,
      });
    });
  });

  it('rejects a TEACHER actor', async () => {
    requireAdmin.mockRejectedValue(new SupabaseActorAuthenticationError('ADMIN role required.'));
    const res = response();
    await handler({method: 'POST', headers: {cookie: 'signed-teacher-session'},
      body: {action: 'teacherSchemaDiagnostic'}}, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('allows an ADMIN and returns counts, columns, linkage and tenant field without row values', async () => {
    const res = response();
    await handler({method: 'POST', headers: {cookie: 'signed-admin-session'},
      body: {action: 'teacherSchemaDiagnostic', organizationId: 'attacker-org'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      diagnostic: {
        tables: {
          teachers: {accessible: true, count: 7, columns: ['branch_subject_id', 'id', 'organization_id', 'user_id']},
          teacher_profiles: {accessible: true, count: 7, columns: ['branch_subject_id', 'id', 'user_id']},
          users: {accessible: true, count: 7, columns: ['email', 'id', 'organization_id', 'password_hash', 'role']},
        },
        teacherCount: 7,
        teacherUserCount: 7,
        matchedCount: 7,
        unmatchedTeacherCount: 0,
        tenantMismatchCount: 0,
        userLink: {profileField: 'user_id', userField: 'id'},
        tenantField: 'organization_id',
      },
    });
    const responseBody = JSON.stringify(res.json.mock.calls[0]);
    expect(responseBody).not.toContain('private@example.test');
    expect(responseBody).not.toContain('not-for-response');
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'organization_id' && call.args[1] === 'org-admin')).toBe(true);
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'users.organization_id' && call.args[1] === 'org-admin')).toBe(true);
    expect(calls.every((call) => !['insert', 'update', 'delete', 'upsert'].includes(call.method))).toBe(true);
  });

  it('reports table failures independently', async () => {
    client.from.mockImplementation((table: string) => {
      if (table === 'teachers') throw new Error('table missing');
      return queryFor(table);
    });
    const res = response();
    await handler({method: 'POST', body: {action: 'teacherSchemaDiagnostic'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    const body = res.json.mock.calls[0][0] as {diagnostic: {tables: Record<string, {accessible: boolean}>}};
    expect(body.diagnostic.tables.teachers.accessible).toBe(false);
    expect(body.diagnostic.tables.teacher_profiles.accessible).toBe(true);
    expect(body.diagnostic.tables.users.accessible).toBe(true);
  });

  it('reports nine tenant-scoped teachers linked to nine TEACHER users with no mismatches', async () => {
    teacherLinks.current = Array.from({length: 9}, (_, index) => ({
      user_id: `teacher-user-${index + 1}`,
      organization_id: 'org-admin',
    }));
    teacherLinks.current.push({user_id: 'other-org-user', organization_id: 'other-org'});
    userLinks.current = Array.from({length: 9}, (_, index) => ({
      id: `teacher-user-${index + 1}`,
      organization_id: 'org-admin',
      role: 'TEACHER',
    }));
    userLinks.current.push({id: 'other-org-user', organization_id: 'other-org', role: 'TEACHER'});

    const res = response();
    await handler({
      method: 'POST',
      body: {action: 'teacherSchemaDiagnostic', organizationId: 'forged-org'},
    }, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.json.mock.calls[0]?.[0] as {diagnostic: Record<string, unknown>};
    expect(payload.diagnostic).toMatchObject({
      teacherCount: 9,
      teacherUserCount: 9,
      matchedCount: 9,
      unmatchedTeacherCount: 0,
      tenantMismatchCount: 0,
    });
    expect(JSON.stringify(payload)).not.toContain('teacher-user-');
    expect(calls).toContainEqual({table: 'teachers', method: 'eq', args: ['organization_id', 'org-admin']});
    expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['organization_id', 'org-admin']});
    expect(calls.every((call) => !['insert', 'update', 'delete', 'upsert'].includes(call.method))).toBe(true);
  });

  it('counts missing and cross-tenant users as unmatched and reports tenant mismatches', async () => {
    teacherLinks.current = [
      {user_id: 'same-org-teacher', organization_id: 'org-admin'},
      {user_id: 'other-org-teacher', organization_id: 'org-admin'},
      {user_id: 'missing-user', organization_id: 'org-admin'},
    ];
    userLinks.current = [
      {id: 'same-org-teacher', organization_id: 'org-admin', role: 'TEACHER'},
      {id: 'other-org-teacher', organization_id: 'other-org', role: 'TEACHER'},
    ];

    const res = response();
    await handler({method: 'POST', body: {action: 'teacherSchemaDiagnostic'}}, res);

    const payload = res.json.mock.calls[0]?.[0] as {diagnostic: Record<string, unknown>};
    expect(payload.diagnostic).toMatchObject({
      teacherCount: 3,
      teacherUserCount: 1,
      matchedCount: 1,
      unmatchedTeacherCount: 2,
      tenantMismatchCount: 1,
    });
  });
});
