import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, results} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const nextResult = (): Result => results.shift() ?? {data: null, error: null};
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    maybeSingle: vi.fn(async () => nextResult()),
    then: vi.fn((resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)),
  };
  return {
    client: {from: vi.fn()},
    query,
    results,
  };
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));

import {
  createAuthCredential,
  createAuthCredentialIfMissing,
  createAuthUser,
  createAuthUserWithCredential,
  deactivateAuthUserById,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  findMustChangePasswordByUserId,
  listAuthUsersByOrganization,
  listMustChangePasswordByUserIds,
  resetAuthCredentialIfUnchanged,
  SupabaseAuthRepositoryError,
  updateAuthCredentialByUserId,
  updateAuthUserById,
} from './supabaseAuthRepository.js';

const userRow = {
  id: 'user-1',
  organization_id: 'org-1',
  email: 'user@example.test',
  display_name: 'User',
  role: 'STUDENT',
  is_active: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.in.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.insert.mockReturnValue(query);
  query.update.mockReturnValue(query);
  query.delete.mockReturnValue(query);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase auth repository', () => {
  it('reads only the approved user fields by normalized email', async () => {
    results.push({data: {
      id: 'admin-1',
      organization_id: 'org-1',
      email: 'admin@example.test',
      display_name: 'Admin',
      role: 'ADMIN',
      is_active: true,
    }, error: null});

    await expect(findAuthUserByEmail('admin@example.test')).resolves.toEqual({
      id: 'admin-1',
      organizationId: 'org-1',
      email: 'admin@example.test',
      displayName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });
    expect(client.from).toHaveBeenCalledWith('users');
    expect(query.select).toHaveBeenCalledWith('id,organization_id,email,display_name,role,is_active');
    expect(query.eq).toHaveBeenCalledWith('email', 'admin@example.test');
  });

  it('reads a session user by ID using the same limited user projection', async () => {
    results.push({data: {...userRow, email: null}, error: null});

    await expect(findAuthUserById('user-1')).resolves.toMatchObject({id: 'user-1', email: null});
    expect(query.select).toHaveBeenCalledWith('id,organization_id,email,display_name,role,is_active');
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1');
  });

  it('lists users in one organization-scoped bulk query and excludes other organizations', async () => {
    results.push({data: [
      userRow,
      {...userRow, id: 'foreign-user', organization_id: 'org-2'},
    ], error: null});

    await expect(listAuthUsersByOrganization('org-1')).resolves.toEqual([{
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
      isActive: true,
    }]);
    expect(client.from).toHaveBeenCalledTimes(1);
    expect(client.from).toHaveBeenCalledWith('users');
    expect(query.select).toHaveBeenCalledWith('id,organization_id,email,display_name,role,is_active');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
    expect(query.order).toHaveBeenCalledWith('id');
  });

  it('reads only first-login status for the requested IDs without selecting credentials', async () => {
    results.push({data: [
      {user_id: 'user-1', must_change_password: true},
      {user_id: 'user-2', must_change_password: false},
      {user_id: 'foreign-user', must_change_password: true},
    ], error: null});

    await expect(listMustChangePasswordByUserIds(['user-1', 'user-2'])).resolves.toEqual(new Map([
      ['user-1', true],
      ['user-2', false],
    ]));
    expect(client.from).toHaveBeenCalledWith('auth_credentials');
    expect(query.select).toHaveBeenCalledWith('user_id,must_change_password');
    expect(query.in).toHaveBeenCalledWith('user_id', ['user-1', 'user-2']);
  });

  it('creates a user with only known columns and the supplied tenant ID', async () => {
    results.push({data: userRow, error: null});

    await expect(createAuthUser({
      id: 'user-1',
      organizationId: 'org-1',
      email: ' USER@example.test ',
      displayName: ' User ',
      role: 'STUDENT',
    })).resolves.toMatchObject({id: 'user-1', organizationId: 'org-1'});
    expect(query.insert).toHaveBeenCalledWith({
      id: 'user-1',
      organization_id: 'org-1',
      email: 'user@example.test',
      display_name: 'User',
      role: 'STUDENT',
      is_active: true,
    });
    expect(query.select).toHaveBeenCalledWith('id,organization_id,email,display_name,role,is_active');
  });

  it('creates credentials using only auth_credentials columns', async () => {
    results.push({data: {
      user_id: 'user-1',
      password_hash: 'pbkdf2$test',
      must_change_password: true,
    }, error: null});

    await expect(createAuthCredential('user-1', 'pbkdf2$test', true)).resolves.toEqual({
      userId: 'user-1',
      passwordHash: 'pbkdf2$test',
      mustChangePassword: true,
    });
    expect(client.from).toHaveBeenCalledWith('auth_credentials');
    expect(query.insert).toHaveBeenCalledWith({
      user_id: 'user-1',
      password_hash: 'pbkdf2$test',
      must_change_password: true,
    });
  });

  it('returns no credential fields from the user-and-credential creation helper', async () => {
    results.push(
      {data: userRow, error: null},
      {data: {
        user_id: 'user-1',
        password_hash: 'pbkdf2$private-hash',
        must_change_password: true,
      }, error: null},
    );

    const result = await createAuthUserWithCredential({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
    }, 'pbkdf2$private-hash', true);

    expect(result).toEqual({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
      isActive: true,
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain('private-hash');
  });

  it('updates credentials including a new hash and must_change_password=false', async () => {
    results.push({data: {
      user_id: 'user-1',
      password_hash: 'pbkdf2$new',
      must_change_password: false,
    }, error: null});

    await expect(updateAuthCredentialByUserId('user-1', {
      passwordHash: 'pbkdf2$new',
      mustChangePassword: false,
    })).resolves.toMatchObject({mustChangePassword: false});
    expect(client.from).toHaveBeenCalledWith('auth_credentials');
    expect(query.update).toHaveBeenCalledWith({
      password_hash: 'pbkdf2$new',
      must_change_password: false,
    });
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('resets only a credential that still matches the previewed hash and flag', async () => {
    results.push({data: {
      user_id: 'user-1', password_hash: 'pbkdf2$new', must_change_password: true,
    }, error: null});
    await expect(resetAuthCredentialIfUnchanged('user-1', 'pbkdf2$old', false, 'pbkdf2$new'))
      .resolves.toMatchObject({userId: 'user-1', mustChangePassword: true});
    expect(query.update).toHaveBeenCalledWith({
      password_hash: 'pbkdf2$new', must_change_password: true,
    });
    expect(query.eq).toHaveBeenCalledWith('password_hash', 'pbkdf2$old');
    expect(query.eq).toHaveBeenCalledWith('must_change_password', false);

    results.push({data: null, error: null});
    await expect(resetAuthCredentialIfUnchanged('user-1', 'pbkdf2$old', false, 'pbkdf2$new'))
      .resolves.toBeNull();
  });

  it('creates a missing credential and treats a concurrent insert as stale', async () => {
    results.push({data: {
      user_id: 'user-1', password_hash: 'pbkdf2$new', must_change_password: true,
    }, error: null});
    await expect(createAuthCredentialIfMissing('user-1', 'pbkdf2$new'))
      .resolves.toMatchObject({userId: 'user-1', mustChangePassword: true});
    expect(query.insert).toHaveBeenCalledWith({
      user_id: 'user-1', password_hash: 'pbkdf2$new', must_change_password: true,
    });

    results.push({data: null, error: {code: '23505', message: 'duplicate key'}});
    await expect(createAuthCredentialIfMissing('user-1', 'pbkdf2$new')).resolves.toBeNull();
    results.push({data: null, error: {code: 'XX000', message: 'database failure'}});
    await expect(createAuthCredentialIfMissing('user-1', 'pbkdf2$new'))
      .rejects.toBeInstanceOf(SupabaseAuthRepositoryError);
  });

  it('updates and deactivates users with both ID and organization filters', async () => {
    results.push({data: {...userRow, display_name: 'Updated'}, error: null});
    await expect(updateAuthUserById('user-1', 'org-1', {displayName: 'Updated'}))
      .resolves.toMatchObject({displayName: 'Updated'});
    expect(query.update).toHaveBeenCalledWith({display_name: 'Updated'});
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');

    vi.clearAllMocks();
    client.from.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    results.push({data: {...userRow, is_active: false}, error: null});
    await expect(deactivateAuthUserById('user-1', 'org-1')).resolves.toMatchObject({isActive: false});
    expect(query.update).toHaveBeenCalledWith({is_active: false});
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
  });

  it('rolls back the user when credential creation fails without logging the hash', async () => {
    const passwordHash = 'pbkdf2$private-hash';
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    results.push(
      {data: userRow, error: null},
      {data: null, error: {message: 'credential failure'}},
      {data: null, error: null},
      {data: null, error: null},
    );

    await expect(createAuthUserWithCredential({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
    }, passwordHash, true)).rejects.toBeInstanceOf(SupabaseAuthRepositoryError);
    expect(client.from.mock.calls.map(([table]) => table))
      .toEqual(['users', 'auth_credentials', 'auth_credentials', 'users']);
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('attempts tenant-scoped user cleanup even when credential cleanup fails', async () => {
    results.push(
      {data: userRow, error: null},
      {data: null, error: {message: 'credential create failure'}},
      {data: null, error: {message: 'credential cleanup failure'}},
      {data: null, error: null},
    );

    await expect(createAuthUserWithCredential({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
    }, 'pbkdf2$private-hash', true)).rejects.toMatchObject({
      name: 'SupabaseAuthRepositoryError',
      message: 'Supabase authentication data operation failed.',
    });
    expect(client.from.mock.calls.map(([table]) => table))
      .toEqual(['users', 'auth_credentials', 'auth_credentials', 'users']);
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
  });

  it('keeps the credential creation failure when tenant-scoped user cleanup fails', async () => {
    results.push(
      {data: userRow, error: null},
      {data: null, error: {message: 'credential create failure'}},
      {data: null, error: null},
      {data: null, error: {message: 'user cleanup failure'}},
    );

    await expect(createAuthUserWithCredential({
      id: 'user-1',
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
    }, 'pbkdf2$private-hash', true)).rejects.toMatchObject({
      name: 'SupabaseAuthRepositoryError',
      message: 'Supabase authentication data operation failed.',
    });
    expect(client.from.mock.calls.map(([table]) => table))
      .toEqual(['users', 'auth_credentials', 'auth_credentials', 'users']);
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
  });

  it('reads password verification fields through users.id', async () => {
    results.push({data: {
      user_id: 'teacher-1',
      password_hash: 'pbkdf2$test',
      must_change_password: true,
    }, error: null});

    await expect(findAuthCredentialByUserId('teacher-1')).resolves.toEqual({
      userId: 'teacher-1',
      passwordHash: 'pbkdf2$test',
      mustChangePassword: true,
    });
    expect(client.from).toHaveBeenCalledWith('auth_credentials');
    expect(query.select).toHaveBeenCalledWith('user_id,password_hash,must_change_password');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'teacher-1');
  });

  it('reads only must_change_password when restoring a session', async () => {
    results.push({data: {must_change_password: true}, error: null});

    await expect(findMustChangePasswordByUserId('user-1')).resolves.toBe(true);
    expect(query.select).toHaveBeenCalledWith('must_change_password');
    expect(query.select).not.toHaveBeenCalledWith(expect.stringContaining('password_hash'));
  });

  it('returns null for missing users or credentials and surfaces Supabase errors', async () => {
    results.push(
      {data: null, error: null},
      {data: null, error: null},
      {data: null, error: {message: 'read error'}},
    );
    await expect(findAuthUserByEmail('missing@example.test')).resolves.toBeNull();
    await expect(findAuthCredentialByUserId('missing-user')).resolves.toBeNull();
    await expect(findAuthUserById('unavailable-user')).rejects.toBeInstanceOf(SupabaseAuthRepositoryError);
  });

  it('rejects missing tenant values and Supabase write errors', async () => {
    await expect(listAuthUsersByOrganization(' ')).rejects.toThrow(SupabaseAuthRepositoryError);
    results.push({data: null, error: {message: 'insert error'}});
    await expect(createAuthUser({
      organizationId: 'org-1',
      email: 'user@example.test',
      displayName: 'User',
      role: 'STUDENT',
    })).rejects.toBeInstanceOf(SupabaseAuthRepositoryError);
  });
});

it('requires the verified hash and first-login flag when committing a forced change', async () => {
  const {updateForcedChangeAuthCredentialByUserId} = await import('./supabaseAuthRepository.js');
  results.push({data:null,error:null});
  expect(await updateForcedChangeAuthCredentialByUserId('student','replacement','verified')).toBeNull();
  expect(query.eq).toHaveBeenCalledWith('password_hash','verified');
  expect(query.eq).toHaveBeenCalledWith('must_change_password',true);
});
