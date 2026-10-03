import {afterEach, describe, expect, it, vi} from 'vitest';

const {sessionUserIdMock, queryMock, runPreflightMock} = vi.hoisted(() => ({
  sessionUserIdMock: vi.fn(),
  queryMock: {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  },
  runPreflightMock: vi.fn(),
}));

vi.mock('../../api/_lib/session.js', () => ({sessionUserId: sessionUserIdMock}));
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {...actual, findMustChangePasswordByUserId: async () => false};
});
vi.mock('../../api/_lib/supabase.js', () => ({
  getSupabaseServerClient: () => ({from: vi.fn(() => queryMock)}),
}));
vi.mock('../../api/_lib/authCredentialMigrationPreflight.js', () => ({
  runAuthCredentialMigrationPreflight: runPreflightMock,
}));

import handler from '../../api/sheets.js';

function responseHarness() {
  const response = {
    code: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.code = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
  };
  return response;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('auth credential migration diagnostic /api/sheets action', () => {
  it('does not run Sheets preflight from a production request', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    sessionUserIdMock.mockReturnValue('verified-admin-id');
    const response = responseHarness();
    await handler({
      method: 'POST', body: {action: 'authCredentialMigrationDiagnostic'},
      headers: {cookie: 'session-cookie'},
    }, response);
    expect(response.code).toBe(410);
    expect(runPreflightMock).not.toHaveBeenCalled();
    expect(queryMock.select).not.toHaveBeenCalled();
  });

  it('verifies the session user from Supabase and returns only aggregate results', async () => {
    sessionUserIdMock.mockReturnValue('verified-admin-id');
    queryMock.select.mockReturnValue(queryMock);
    queryMock.eq.mockReturnValue(queryMock);
    queryMock.maybeSingle.mockResolvedValue({
      data: {
        id: 'verified-admin-id',
        organization_id: 'org-server',
        role: 'ADMIN',
        is_active: true,
      },
      error: null,
    });
    runPreflightMock.mockResolvedValue({googleTotalUsers: 28, migrationReady: true});
    const response = responseHarness();

    await handler({method: 'POST', body: {action: 'authCredentialMigrationDiagnostic', role: 'ADMIN', organizationId: 'forged-org'}, headers: {cookie: 'session-cookie'}}, response);

    expect(queryMock.select).toHaveBeenCalledWith('id,organization_id,role,is_active');
    expect(queryMock.eq).toHaveBeenCalledWith('id', 'verified-admin-id');
    expect(runPreflightMock).toHaveBeenCalledOnce();
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(response.body).toEqual({googleTotalUsers: 28, migrationReady: true});
  });

  it('rejects a non-admin actor and ignores client authorization fields', async () => {
    sessionUserIdMock.mockReturnValue('verified-teacher-id');
    queryMock.select.mockReturnValue(queryMock);
    queryMock.eq.mockReturnValue(queryMock);
    queryMock.maybeSingle.mockResolvedValue({
      data: {
        id: 'verified-teacher-id',
        organization_id: 'org-server',
        role: 'TEACHER',
        is_active: true,
      },
      error: null,
    });
    const response = responseHarness();

    await handler({
      method: 'POST', body: {action: 'authCredentialMigrationDiagnostic', role: 'ADMIN', organizationId: 'forged-org'},
      headers: {cookie: 'session-cookie'},
      role: 'ADMIN',
      organizationId: 'forged-org',
    } as never, response);

    expect(response.code).toBe(403);
    expect(runPreflightMock).not.toHaveBeenCalled();
  });

  it('rejects inactive or unknown session users', async () => {
    sessionUserIdMock.mockReturnValue('session-id');
    queryMock.select.mockReturnValue(queryMock);
    queryMock.eq.mockReturnValue(queryMock);
    queryMock.maybeSingle.mockResolvedValue({
      data: {id: 'session-id', organization_id: 'org-server', role: 'ADMIN', is_active: false},
      error: null,
    });
    const response = responseHarness();

    await handler({method: 'POST', body: {action: 'authCredentialMigrationDiagnostic', role: 'ADMIN', organizationId: 'forged-org'}}, response);

    expect(response.code).toBe(403);
    expect(runPreflightMock).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated requests before querying Supabase', async () => {
    sessionUserIdMock.mockReturnValue('');
    const response = responseHarness();

    await handler({method: 'POST', body: {action: 'authCredentialMigrationDiagnostic', role: 'ADMIN', organizationId: 'forged-org'}}, response);

    expect(response.code).toBe(401);
    expect(queryMock.maybeSingle).not.toHaveBeenCalled();
    expect(runPreflightMock).not.toHaveBeenCalled();
  });

  it('requires POST without performing any reads for GET', async () => {
    const response = responseHarness();
    await handler({method: 'GET', body: {action: 'authCredentialMigrationDiagnostic'}}, response);
    expect(response.code).toBe(405);
    expect(queryMock.maybeSingle).not.toHaveBeenCalled();
    expect(runPreflightMock).not.toHaveBeenCalled();
  });

  it('does not expose sensitive diagnostic failure details', async () => {
    sessionUserIdMock.mockReturnValue('verified-admin-id');
    queryMock.select.mockReturnValue(queryMock);
    queryMock.eq.mockReturnValue(queryMock);
    queryMock.maybeSingle.mockResolvedValue({data: {
      id: 'verified-admin-id', organization_id: 'org-server', role: 'ADMIN', is_active: true,
    }, error: null});
    runPreflightMock.mockRejectedValue(new Error('private@example.test password hash salt'));
    const response = responseHarness();
    await handler({method: 'POST', body: {action: 'authCredentialMigrationDiagnostic'}}, response);
    expect(response.code).toBe(503);
    expect(response.body).toEqual({success: false, error: 'Credential preflight çalıştırılamadı.'});
  });
});
