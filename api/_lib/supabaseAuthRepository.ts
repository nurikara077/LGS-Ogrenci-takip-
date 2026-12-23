import {getSupabaseServerClient} from './supabase.js';

export type SupabaseAuthUser = {
  id: string;
  organizationId: string | null;
  email: string | null;
  displayName: string;
  role: string;
  isActive: boolean;
};

export type SupabaseAuthCredential = {
  userId: string;
  passwordHash: string;
  mustChangePassword: boolean;
};

export type CreateSupabaseAuthUserInput = {
  id?: string;
  organizationId: string;
  email: string;
  displayName: string;
  role: string;
};

export type UpdateSupabaseAuthUserInput = {
  email?: string;
  displayName?: string;
  isActive?: boolean;
};

export type UpdateSupabaseAuthCredentialInput = {
  passwordHash?: string;
  mustChangePassword?: boolean;
};

export class SupabaseAuthRepositoryError extends Error {
  constructor() {
    super('Supabase authentication data operation failed.');
    this.name = 'SupabaseAuthRepositoryError';
  }
}

function repositoryError(error: unknown): SupabaseAuthRepositoryError {
  return error instanceof SupabaseAuthRepositoryError ? error : new SupabaseAuthRepositoryError();
}

type UserRow = {
  id: unknown;
  organization_id: unknown;
  email: unknown;
  display_name: unknown;
  role: unknown;
  is_active: unknown;
};

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function requiredValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
}

function mapUserRow(value: unknown): SupabaseAuthUser | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new SupabaseAuthRepositoryError();
  const row = value as UserRow;
  const id = row.id;
  const organizationId = row.organization_id;
  const email = row.email;
  const displayName = row.display_name;
  const role = row.role;
  const isActive = row.is_active;
  if (
    typeof id !== 'string'
    || !isNullableString(organizationId)
    || !isNullableString(email)
    || typeof displayName !== 'string'
    || typeof role !== 'string'
    || typeof isActive !== 'boolean'
  ) {
    throw new SupabaseAuthRepositoryError();
  }
  return {
    id,
    organizationId,
    email,
    displayName,
    role,
    isActive,
  };
}

function mapUserRows(value: unknown): SupabaseAuthUser[] {
  if (!Array.isArray(value)) throw new SupabaseAuthRepositoryError();
  return value.map((row) => {
    const user = mapUserRow(row);
    if (!user) throw new SupabaseAuthRepositoryError();
    return user;
  });
}

function mapCredentialRow(value: unknown): SupabaseAuthCredential | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new SupabaseAuthRepositoryError();
  const row = value as {user_id?: unknown; password_hash?: unknown; must_change_password?: unknown};
  if (
    typeof row.user_id !== 'string'
    || typeof row.password_hash !== 'string'
    || typeof row.must_change_password !== 'boolean'
  ) {
    throw new SupabaseAuthRepositoryError();
  }
  return {
    userId: row.user_id,
    passwordHash: row.password_hash,
    mustChangePassword: row.must_change_password,
  };
}

export async function listAuthUsersByOrganization(organizationId: string): Promise<SupabaseAuthUser[]> {
  try {
    const tenantId = requiredValue(organizationId, 'organizationId');
    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .select('id,organization_id,email,display_name,role,is_active')
      .eq('organization_id', tenantId)
      .order('id');
    if (error) throw new SupabaseAuthRepositoryError();
    return mapUserRows(data).filter((user) => user.organizationId === tenantId);
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function listMustChangePasswordByUserIds(userIds: readonly string[]): Promise<Map<string, boolean>> {
  if (userIds.length === 0) return new Map();
  try {
    const requestedIds = new Set(userIds.map((userId) => requiredValue(userId, 'userId')));
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .select('user_id,must_change_password')
      .in('user_id', Array.from(requestedIds));
    if (error || !Array.isArray(data)) throw new SupabaseAuthRepositoryError();
    const result = new Map<string, boolean>();
    for (const value of data) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new SupabaseAuthRepositoryError();
      }
      const row = value as {user_id?: unknown; must_change_password?: unknown};
      if (typeof row.user_id !== 'string' || typeof row.must_change_password !== 'boolean') {
        throw new SupabaseAuthRepositoryError();
      }
      if (requestedIds.has(row.user_id)) result.set(row.user_id, row.must_change_password);
    }
    return result;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function findAuthUserByEmail(email: string): Promise<SupabaseAuthUser | null> {
  try {
    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .select('id,organization_id,email,display_name,role,is_active')
      .eq('email', email)
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    return mapUserRow(data);
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function findAuthUserById(userId: string): Promise<SupabaseAuthUser | null> {
  try {
    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .select('id,organization_id,email,display_name,role,is_active')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    return mapUserRow(data);
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function createAuthUser(input: CreateSupabaseAuthUserInput): Promise<SupabaseAuthUser> {
  try {
    const organizationId = requiredValue(input.organizationId, 'organizationId');
    const email = requiredValue(input.email, 'email').toLowerCase();
    const displayName = requiredValue(input.displayName, 'displayName');
    const role = requiredValue(input.role, 'role');
    const id = input.id === undefined ? crypto.randomUUID() : requiredValue(input.id, 'id');
    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .insert({
        id,
        organization_id: organizationId,
        email,
        display_name: displayName,
        role,
        is_active: true,
      })
      .select('id,organization_id,email,display_name,role,is_active')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const user = mapUserRow(data);
    if (!user) throw new SupabaseAuthRepositoryError();
    return user;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function updateAuthUserById(
  userId: string,
  organizationId: string,
  updates: UpdateSupabaseAuthUserInput,
): Promise<SupabaseAuthUser> {
  try {
    const id = requiredValue(userId, 'userId');
    const tenantId = requiredValue(organizationId, 'organizationId');
    const values: Record<string, string | boolean> = {};
    if (updates.email !== undefined) values.email = requiredValue(updates.email, 'email').toLowerCase();
    if (updates.displayName !== undefined) values.display_name = requiredValue(updates.displayName, 'displayName');
    if (updates.isActive !== undefined) values.is_active = updates.isActive;
    if (Object.keys(values).length === 0) throw new Error('At least one user field must be updated.');

    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .update(values)
      .eq('id', id)
      .eq('organization_id', tenantId)
      .select('id,organization_id,email,display_name,role,is_active')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const user = mapUserRow(data);
    if (!user || user.organizationId !== tenantId) throw new SupabaseAuthRepositoryError();
    return user;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function deactivateAuthUserById(userId: string, organizationId: string): Promise<SupabaseAuthUser> {
  return updateAuthUserById(userId, organizationId, {isActive: false});
}

export async function createAuthCredential(
  userId: string,
  passwordHash: string,
  mustChangePassword: boolean,
): Promise<SupabaseAuthCredential> {
  try {
    const id = requiredValue(userId, 'userId');
    const hash = requiredValue(passwordHash, 'passwordHash');
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .insert({
        user_id: id,
        password_hash: hash,
        must_change_password: mustChangePassword,
      })
      .select('user_id,password_hash,must_change_password')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const credential = mapCredentialRow(data);
    if (!credential) throw new SupabaseAuthRepositoryError();
    return credential;
  } catch (error) {
    throw repositoryError(error);
  }
}

/** Create a first login credential only if no credential exists for this user. */
export async function createAuthCredentialIfMissing(
  userId: string,
  passwordHash: string,
): Promise<SupabaseAuthCredential | null> {
  try {
    const id = requiredValue(userId, 'userId');
    const hash = requiredValue(passwordHash, 'passwordHash');
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .insert({user_id: id, password_hash: hash, must_change_password: true})
      .select('user_id,password_hash,must_change_password')
      .maybeSingle();
    if (error?.code === '23505') return null;
    if (error) throw new SupabaseAuthRepositoryError();
    const credential = mapCredentialRow(data);
    if (!credential || credential.userId !== id || credential.passwordHash !== hash
      || credential.mustChangePassword !== true) throw new SupabaseAuthRepositoryError();
    return credential;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function updateAuthCredentialByUserId(
  userId: string,
  updates: UpdateSupabaseAuthCredentialInput,
): Promise<SupabaseAuthCredential> {
  try {
    const id = requiredValue(userId, 'userId');
    const values: Record<string, string | boolean> = {};
    if (updates.passwordHash !== undefined) values.password_hash = requiredValue(updates.passwordHash, 'passwordHash');
    if (updates.mustChangePassword !== undefined) values.must_change_password = updates.mustChangePassword;
    if (Object.keys(values).length === 0) throw new Error('At least one credential field must be updated.');

    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .update(values)
      .eq('user_id', id)
      .select('user_id,password_hash,must_change_password')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const credential = mapCredentialRow(data);
    if (!credential) throw new SupabaseAuthRepositoryError();
    return credential;
  } catch (error) {
    throw repositoryError(error);
  }
}

/** Reset only the credential observed during the administrator's preview. */
export async function resetAuthCredentialIfUnchanged(
  userId: string,
  expectedPasswordHash: string,
  expectedMustChangePassword: boolean,
  newPasswordHash: string,
): Promise<SupabaseAuthCredential | null> {
  try {
    const id = requiredValue(userId, 'userId');
    const previousHash = requiredValue(expectedPasswordHash, 'expectedPasswordHash');
    const nextHash = requiredValue(newPasswordHash, 'newPasswordHash');
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .update({password_hash: nextHash, must_change_password: true})
      .eq('user_id', id)
      .eq('password_hash', previousHash)
      .eq('must_change_password', expectedMustChangePassword)
      .select('user_id,password_hash,must_change_password')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const credential = mapCredentialRow(data);
    if (credential && (credential.userId !== id
      || credential.passwordHash !== nextHash
      || credential.mustChangePassword !== true)) {
      throw new SupabaseAuthRepositoryError();
    }
    return credential;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function updateForcedChangeAuthCredentialByUserId(
  userId: string,
  passwordHash: string,
  expectedPasswordHash: string,
): Promise<SupabaseAuthCredential | null> {
  try {
    const id = requiredValue(userId, 'userId');
    const hash = requiredValue(passwordHash, 'passwordHash');
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .update({password_hash: hash, must_change_password: false})
      .eq('user_id', id)
      .eq('password_hash', requiredValue(expectedPasswordHash, 'expectedPasswordHash'))
      .eq('must_change_password', true)
      .select('user_id,password_hash,must_change_password')
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    const credential = mapCredentialRow(data);
    if (credential && (credential.userId !== id || credential.mustChangePassword)) {
      throw new SupabaseAuthRepositoryError();
    }
    return credential;
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function createAuthUserWithCredential(
  input: CreateSupabaseAuthUserInput,
  passwordHash: string,
  mustChangePassword: boolean,
): Promise<SupabaseAuthUser> {
  const user = await createAuthUser(input);
  try {
    await createAuthCredential(user.id, passwordHash, mustChangePassword);
    return user;
  } catch (createError) {
    try {
      const {error} = await getSupabaseServerClient()
        .from('auth_credentials')
        .delete()
        .eq('user_id', user.id);
      if (error) throw new SupabaseAuthRepositoryError();
    } catch {
      // Continue with the tenant-scoped user cleanup.
    }
    try {
      const {error} = await getSupabaseServerClient()
        .from('users')
        .delete()
        .eq('id', user.id)
        .eq('organization_id', user.organizationId);
      if (error) throw new SupabaseAuthRepositoryError();
    } catch {
      // Preserve the original credential creation error.
    }
    throw repositoryError(createError);
  }
}

export async function findAuthCredentialByUserId(userId: string): Promise<SupabaseAuthCredential | null> {
  try {
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .select('user_id,password_hash,must_change_password')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    return mapCredentialRow(data);
  } catch (error) {
    throw repositoryError(error);
  }
}

export async function findMustChangePasswordByUserId(userId: string): Promise<boolean | null> {
  try {
    const {data, error} = await getSupabaseServerClient()
      .from('auth_credentials')
      .select('must_change_password')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new SupabaseAuthRepositoryError();
    if (data == null) return null;
    if (
      typeof data !== 'object'
      || Array.isArray(data)
      || typeof (data as {must_change_password?: unknown}).must_change_password !== 'boolean'
    ) {
      throw new SupabaseAuthRepositoryError();
    }
    return (data as {must_change_password: boolean}).must_change_password;
  } catch (error) {
    throw repositoryError(error);
  }
}
