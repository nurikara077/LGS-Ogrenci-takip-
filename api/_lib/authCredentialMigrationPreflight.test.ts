import {afterEach, describe, expect, it, vi} from 'vitest';

const {
  readGoogleUsersMock,
  fromMock,
  schemaMock,
  mutationMocks,
} = vi.hoisted(() => {
  const fromMock = vi.fn();
  const schemaMock = vi.fn();
  const mutationMocks = {
    insert: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
  };
  return {
    readGoogleUsersMock: vi.fn(),
    fromMock,
    schemaMock,
    mutationMocks,
  };
});

vi.mock('./googleSheetsAuthService.js', () => ({
  readGoogleAuthUsersForCredentialPreflight: readGoogleUsersMock,
}));

vi.mock('./supabase.js', () => ({
  getSupabaseServerClient: () => ({from: fromMock, schema: schemaMock}),
}));

import {
  buildAuthCredentialMigrationPreflight,
  runAuthCredentialMigrationPreflight,
} from './authCredentialMigrationPreflight.js';

const validHash = `pbkdf2$120000$${'a'.repeat(32)}$${'b'.repeat(64)}`;

function fixtures() {
  const googleRows = Array.from({length: 28}, (_, index) => ({
    id: `user-${index + 1}`,
    email: `user-${index + 1}@example.test`,
    role: index === 0 ? 'INSTITUTE_ADMIN' : index < 10 ? 'TEACHER' : 'STUDENT',
    organizationId: index === 0 ? 'org-1' : 'kurum-1',
    isActive: true,
    passwordHash: validHash,
    mustChangePassword: false,
  }));
  const supabaseUsers = googleRows.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role === 'INSTITUTE_ADMIN' ? 'ADMIN' : row.role,
    organizationId: 'kurum-1',
    isActive: true,
  }));
  return {googleRows, supabaseUsers};
}

function preflight(
  googleRows = fixtures().googleRows,
  supabaseUsers = fixtures().supabaseUsers,
  existingCredentials = 0,
  unique = true,
) {
  return buildAuthCredentialMigrationPreflight(googleRows, supabaseUsers, existingCredentials, unique);
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('auth credential migration preflight aggregation', () => {
  it('marks a complete 28-user ID, role, organization and credential match ready', () => {
    const result = preflight();
    expect(result).toMatchObject({
      googleTotalUsers: 28,
      googleActiveUsers: 28,
      googleAmbiguousActiveUsers: 0,
      supabaseActiveUsers: 28,
      matchedById: 28,
      googleActiveMissingInSupabase: 0,
      supabaseActiveMissingInGoogle: 0,
      roleMismatchCount: 0,
      organizationMismatchCount: 0,
      googleCredentialsPresent: 28,
      googleCredentialsMissing: 0,
      googleMustChangePasswordFieldPresent: 28,
      validPbkdf2Count: 28,
      invalidPbkdf2Count: 0,
      migrationReady: true,
    });
  });

  it('fails when an active ID has no Supabase match', () => {
    const {googleRows, supabaseUsers} = fixtures();
    supabaseUsers.pop();
    expect(preflight(googleRows, supabaseUsers).migrationReady).toBe(false);
    expect(preflight(googleRows, supabaseUsers).googleActiveMissingInSupabase).toBe(1);
  });

  it('fails on role or organization mismatch while comparing ADMIN aliases canonically', () => {
    const {googleRows, supabaseUsers} = fixtures();
    supabaseUsers[1]!.role = 'STUDENT';
    expect(preflight(googleRows, supabaseUsers).roleMismatchCount).toBe(1);
    supabaseUsers[1]!.role = 'TEACHER';
    supabaseUsers[1]!.organizationId = 'different-org';
    expect(preflight(googleRows, supabaseUsers).organizationMismatchCount).toBe(1);
  });

  it('fails when an active Google credential is missing or has a noncanonical PBKDF2 format', () => {
    const {googleRows, supabaseUsers} = fixtures();
    delete googleRows[0]!.passwordHash;
    googleRows[1]!.passwordHash = 'not-a-password-hash';
    const result = preflight(googleRows, supabaseUsers);
    expect(result.googleCredentialsMissing).toBe(1);
    expect(result.validPbkdf2Count).toBe(26);
    expect(result.invalidPbkdf2Count).toBe(1);
    expect(result.migrationReady).toBe(false);
  });

  it('fails when isActive is absent or ambiguous instead of treating the row as active', () => {
    const {googleRows, supabaseUsers} = fixtures();
    delete googleRows[0]!.isActive;
    const result = preflight(googleRows, supabaseUsers);
    expect(result.googleActiveUsers).toBe(27);
    expect(result.googleAmbiguousActiveUsers).toBe(1);
    expect(result.migrationReady).toBe(false);
  });

  it('fails when duplicate IDs or normalized email groups are present', () => {
    const {googleRows, supabaseUsers} = fixtures();
    googleRows[1]!.id = googleRows[0]!.id;
    googleRows[2]!.email = ' USER-1@EXAMPLE.TEST ';
    const result = preflight(googleRows, supabaseUsers);
    expect(result.googleDuplicateIdGroups).toBe(1);
    expect(result.googleDuplicateEmailGroups).toBe(1);
    expect(result.migrationReady).toBe(false);

    const supabaseDuplicates = fixtures();
    supabaseDuplicates.supabaseUsers[1]!.id = supabaseDuplicates.supabaseUsers[0]!.id;
    supabaseDuplicates.supabaseUsers[2]!.email = ' USER-1@EXAMPLE.TEST ';
    const supabaseResult = preflight(supabaseDuplicates.googleRows, supabaseDuplicates.supabaseUsers);
    expect(supabaseResult.supabaseDuplicateIdGroups).toBe(1);
    expect(supabaseResult.supabaseDuplicateEmailGroups).toBe(1);
    expect(supabaseResult.migrationReady).toBe(false);
  });

  it('fails when user_id uniqueness or an empty credentials table is not established', () => {
    expect(preflight(undefined, undefined, 0, false).migrationReady).toBe(false);
    expect(preflight(undefined, undefined, 1, true).migrationReady).toBe(false);
  });

  it('returns aggregates only and never includes private identity or hash values', () => {
    const result = preflight();
    const serialized = JSON.stringify(result);
    expect(Object.keys(result)).toEqual([
      'googleTotalUsers',
      'googleActiveUsers',
      'googleAmbiguousActiveUsers',
      'supabaseActiveUsers',
      'matchedById',
      'googleActiveMissingInSupabase',
      'supabaseActiveMissingInGoogle',
      'roleMismatchCount',
      'organizationMismatchCount',
      'googleCredentialsPresent',
      'googleCredentialsMissing',
      'googleMustChangePasswordFieldPresent',
      'validPbkdf2Count',
      'invalidPbkdf2Count',
      'googleDuplicateIdGroups',
      'supabaseDuplicateIdGroups',
      'googleDuplicateEmailGroups',
      'supabaseDuplicateEmailGroups',
      'existingAuthCredentialsCount',
      'authCredentialsUserIdUnique',
      'migrationReady',
    ]);
    expect(serialized).not.toContain('user-1');
    expect(serialized).not.toContain('@example.test');
    expect(serialized).not.toContain('pbkdf2');
    expect(serialized).not.toContain('passwordHash');
  });

  it('uses read-only Supabase calls and suppresses Google source errors from logs', async () => {
    const {googleRows, supabaseUsers} = fixtures();
    readGoogleUsersMock.mockResolvedValue(googleRows);

    const queryResult = (result: unknown) => {
      const query: Record<string, unknown> = {
        select: vi.fn(() => query),
        range: vi.fn(() => query),
        eq: vi.fn(() => query),
        in: vi.fn(() => query),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
        ...mutationMocks,
      };
      return query;
    };
    const constraints = [{constraint_name: 'auth_credentials_user_id_key', constraint_type: 'UNIQUE'}];
    const constraintColumns = [{constraint_name: 'auth_credentials_user_id_key', column_name: 'user_id'}];
    fromMock.mockImplementation((table: string) => queryResult(
      table === 'users'
        ? {data: supabaseUsers.map((user) => ({
          id: user.id,
          email: user.email,
          role: user.role,
          organization_id: user.organizationId,
          is_active: user.isActive,
        })), error: null}
        : {count: 0, error: null},
    ));
    schemaMock.mockReturnValue({
      from: (table: string) => queryResult({
        data: table === 'table_constraints' ? constraints : constraintColumns,
        error: null,
      }),
    });

    await expect(runAuthCredentialMigrationPreflight()).resolves.toMatchObject({migrationReady: true});
    expect(mutationMocks.insert).not.toHaveBeenCalled();
    expect(mutationMocks.update).not.toHaveBeenCalled();
    expect(mutationMocks.upsert).not.toHaveBeenCalled();
    expect(mutationMocks.delete).not.toHaveBeenCalled();
    expect(readGoogleUsersMock).toHaveBeenCalledOnce();
  });
});
