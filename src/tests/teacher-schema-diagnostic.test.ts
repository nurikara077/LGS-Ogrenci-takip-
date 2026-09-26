import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {client, sessionUserId, requireAdmin, calls} = vi.hoisted(() => ({
  client: {from: vi.fn()},
  sessionUserId: vi.fn(),
  requireAdmin: vi.fn(),
  calls: [] as Array<{table: string; method: string; args: unknown[]}>,
}));
vi.mock('../../api/session.js', () => ({sessionUserId}));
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
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order']) {
    query[method] = (...args: unknown[]) => {
      calls.push({table, method, args});
      if (method === 'select') selection = args;
      return query;
    };
  }
  query.limit = async (...args: unknown[]) => {
    calls.push({table, method: 'limit', args});
    const rows: Record<string, unknown>[] = {
      teachers: [{id: 'teacher-profile', organization_id: 'org-admin', user_id: 'user-1', branch_subject_id: 'subject-1'}],
      teacher_profiles: [{id: 'profile-1', user_id: 'user-1', branch_subject_id: 'subject-1', users: {organization_id: 'org-admin'}}],
      users: [{id: 'user-1', organization_id: 'org-admin', role: 'TEACHER', email: 'private@example.test', password_hash: 'not-for-response'}],
    }[table] ?? [];
    return {data: rows, error: null};
  };
  query.then = (resolve: (value: unknown) => unknown, reject: (reason?: unknown) => unknown) => {
    const options = Array.isArray(selection) ? selection[1] as {head?: boolean} | undefined : undefined;
    if (!options?.head) return Promise.resolve().then(resolve, reject);
    const filters = calls.filter((call) => call.table === table && call.method === 'eq');
    const tenantFilter = filters.find((call) => call.args[0] === 'organization_id' || call.args[0] === 'users.organization_id');
    const roleFilter = filters.find((call) => call.args[0] === 'role');
    const count = table === 'teachers' ? (tenantFilter?.args[1] === 'org-admin' ? 7 : 0)
      : table === 'teacher_profiles' ? (tenantFilter?.args[1] === 'org-admin' ? 7 : 0)
        : tenantFilter?.args[1] === 'org-admin' && roleFilter?.args[1] === 'TEACHER' ? 7 : 0;
    return Promise.resolve({data: null, count, error: null}).then(resolve, reject);
  };
  return query;
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  sessionUserId.mockReturnValue('admin-user');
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
});
