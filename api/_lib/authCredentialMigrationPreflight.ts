import {readGoogleAuthUsersForCredentialPreflight} from './googleSheetsAuthService.js';
import {getSupabaseServerClient} from './supabase.js';

const EXPECTED_ACTIVE_USER_COUNT = 28;
const USER_PAGE_SIZE = 1000;
const CANONICAL_PBKDF2_HASH = /^pbkdf2\$120000\$[0-9A-Fa-f]{32}\$[0-9A-Fa-f]{64}$/;

export type AuthCredentialMigrationPreflight = {
  googleTotalUsers: number;
  googleActiveUsers: number;
  googleAmbiguousActiveUsers: number;
  supabaseActiveUsers: number;
  matchedById: number;
  googleActiveMissingInSupabase: number;
  supabaseActiveMissingInGoogle: number;
  roleMismatchCount: number;
  organizationMismatchCount: number;
  googleCredentialsPresent: number;
  googleCredentialsMissing: number;
  googleMustChangePasswordFieldPresent: number;
  validPbkdf2Count: number;
  invalidPbkdf2Count: number;
  googleDuplicateIdGroups: number;
  supabaseDuplicateIdGroups: number;
  googleDuplicateEmailGroups: number;
  supabaseDuplicateEmailGroups: number;
  existingAuthCredentialsCount: number;
  authCredentialsUserIdUnique: boolean;
  migrationReady: boolean;
};

type UserIdentity = {
  id: string;
  email: string | null;
  role: string;
  organizationId: string | null;
  isActive: boolean;
};

function valueFrom(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
  }
  return undefined;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function mapGoogleUser(row: Record<string, unknown>): UserIdentity & {
  isActive: boolean;
  activeIsAmbiguous: boolean;
  passwordHash: string | null;
  hasMustChangePassword: boolean;
} {
  const isActiveValue = valueFrom(row, ['isActive']);
  const hashValue = valueFrom(row, ['passwordHash']);
  return {
    id: String(valueFrom(row, ['id', 'ID', 'key']) ?? '').trim(),
    email: stringOrNull(valueFrom(row, ['email', 'eposta'])),
    role: String(valueFrom(row, ['role', 'rol']) ?? ''),
    organizationId: stringOrNull(valueFrom(row, ['organizationId', 'institutionId', 'kurumId'])),
    isActive: isActiveValue === true,
    activeIsAmbiguous: typeof isActiveValue !== 'boolean',
    passwordHash: typeof hashValue === 'string' && hashValue.length > 0 ? hashValue : null,
    hasMustChangePassword: Object.prototype.hasOwnProperty.call(row, 'mustChangePassword'),
  };
}

function countDuplicateGroups(values: Array<string | null>): number {
  const counts = new Map<string, number>();
  for (const rawValue of values) {
    const value = rawValue?.trim();
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.values()].filter((count) => count > 1).length;
}

function normalizeEmail(value: string): string {
  const replacements: Record<string, string> = {
    ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u',
    Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u',
  };
  return value.trim().split('').map((character) => replacements[character] ?? character).join('').toLowerCase();
}

function countDuplicateEmailGroups(values: Array<string | null>): number {
  return countDuplicateGroups(values.map((value) => value === null ? null : normalizeEmail(value)));
}

function safeSupabaseUser(value: unknown): UserIdentity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Credential preflight users read failed.');
  }
  const row = value as Record<string, unknown>;
  const id = row.id;
  const email = row.email;
  const role = row.role;
  const organizationId = row.organization_id;
  const isActive = row.is_active;
  if (
    typeof id !== 'string'
    || !isNullableString(email)
    || typeof role !== 'string'
    || !isNullableString(organizationId)
    || typeof isActive !== 'boolean'
  ) {
    throw new Error('Credential preflight users read failed.');
  }
  return {
    id,
    email,
    role,
    organizationId,
    isActive,
  };
}

async function readSupabaseUsers(): Promise<UserIdentity[]> {
  const supabase = getSupabaseServerClient();
  const users: UserIdentity[] = [];
  for (let offset = 0; ; offset += USER_PAGE_SIZE) {
    const {data, error} = await supabase
      .from('users')
      .select('id,organization_id,email,role,is_active')
      .range(offset, offset + USER_PAGE_SIZE - 1);
    if (error || !Array.isArray(data)) throw new Error('Credential preflight users read failed.');
    users.push(...data.map(safeSupabaseUser));
    if (data.length < USER_PAGE_SIZE) return users;
  }
}

async function readExistingCredentialCount(): Promise<number> {
  const {count, error} = await getSupabaseServerClient()
    .from('auth_credentials')
    .select('user_id', {count: 'exact', head: true});
  if (error || count === null) throw new Error('Credential preflight credential count failed.');
  return count;
}

async function readAuthCredentialsUserIdUniqueness(): Promise<boolean> {
  try {
    const metadata = getSupabaseServerClient().schema('information_schema');
    const [constraints, columns] = await Promise.all([
      metadata.from('table_constraints')
        .select('constraint_name,constraint_type')
        .eq('table_schema', 'public')
        .eq('table_name', 'auth_credentials')
        .in('constraint_type', ['UNIQUE', 'PRIMARY KEY']),
      metadata.from('key_column_usage')
        .select('constraint_name,column_name')
        .eq('table_schema', 'public')
        .eq('table_name', 'auth_credentials'),
    ]);
    if (
      constraints.error
      || columns.error
      || !Array.isArray(constraints.data)
      || !Array.isArray(columns.data)
    ) return false;

    const uniqueConstraintNames = new Set(
      constraints.data.map((row) => row.constraint_name)
        .filter((name): name is string => typeof name === 'string'),
    );
    const columnsByConstraint = new Map<string, string[]>();
    for (const row of columns.data) {
      if (typeof row.constraint_name !== 'string' || typeof row.column_name !== 'string') continue;
      const current = columnsByConstraint.get(row.constraint_name) ?? [];
      current.push(row.column_name);
      columnsByConstraint.set(row.constraint_name, current);
    }
    return [...uniqueConstraintNames].some((name) => {
      const constraintColumns = columnsByConstraint.get(name);
      return constraintColumns?.length === 1 && constraintColumns[0] === 'user_id';
    });
  } catch {
    return false;
  }
}

function isRoleCompatible(googleRole: string, supabaseRole: string): boolean {
  const roleForComparison = (role: string): string | null => {
    if (role === 'ADMIN' || role === 'INSTITUTE_ADMIN') return 'ADMIN';
    if (role === 'TEACHER' || role === 'STUDENT') return role;
    return null;
  };
  const google = roleForComparison(googleRole);
  return google !== null && google === roleForComparison(supabaseRole);
}

function isOrganizationCompatible(googleOrganizationId: string | null, supabaseOrganizationId: string | null): boolean {
  if (!googleOrganizationId?.trim() || !supabaseOrganizationId?.trim()) return false;
  const normalize = (value: string) => {
    const normalized = value.trim().toLowerCase();
    return normalized === 'org-1' ? 'kurum-1' : normalized;
  };
  return normalize(googleOrganizationId) === normalize(supabaseOrganizationId);
}

export function buildAuthCredentialMigrationPreflight(
  googleRows: Record<string, unknown>[],
  supabaseUsers: UserIdentity[],
  existingAuthCredentialsCount: number,
  authCredentialsUserIdUnique: boolean,
): AuthCredentialMigrationPreflight {
  const googleUsers = googleRows.map(mapGoogleUser);
  const googleActiveUsers = googleUsers.filter((user) => user.isActive);
  const googleAmbiguousActiveUsers = googleUsers.filter((user) => user.activeIsAmbiguous).length;
  const activeSupabaseUsers = supabaseUsers.filter((user) => user.isActive);
  const googleById = new Map<string, typeof googleActiveUsers>();
  const supabaseById = new Map<string, UserIdentity[]>();

  for (const user of googleActiveUsers) {
    if (user.id) googleById.set(user.id, [...(googleById.get(user.id) ?? []), user]);
  }
  for (const user of activeSupabaseUsers) {
    if (user.id) supabaseById.set(user.id, [...(supabaseById.get(user.id) ?? []), user]);
  }

  let matchedById = 0;
  let googleActiveMissingInSupabase = 0;
  let supabaseActiveMissingInGoogle = 0;
  let roleMismatchCount = 0;
  let organizationMismatchCount = 0;
  for (const user of googleActiveUsers) {
    const matches = user.id ? supabaseById.get(user.id) : undefined;
    if (!user.id || googleById.get(user.id)?.length !== 1 || matches?.length !== 1) {
      googleActiveMissingInSupabase += 1;
      continue;
    }
    matchedById += 1;
    const supabaseUser = matches[0]!;
    if (!isRoleCompatible(user.role, supabaseUser.role)) roleMismatchCount += 1;
    if (!isOrganizationCompatible(user.organizationId, supabaseUser.organizationId)) organizationMismatchCount += 1;
  }
  for (const user of activeSupabaseUsers) {
    const matches = user.id ? googleById.get(user.id) : undefined;
    if (!user.id || matches?.length !== 1 || supabaseById.get(user.id)?.length !== 1) {
      supabaseActiveMissingInGoogle += 1;
    }
  }

  const googleCredentialsPresent = googleActiveUsers.filter((user) => user.passwordHash !== null).length;
  const googleCredentialsMissing = googleActiveUsers.length - googleCredentialsPresent;
  const validPbkdf2Count = googleActiveUsers.filter(
    (user) => user.passwordHash !== null && CANONICAL_PBKDF2_HASH.test(user.passwordHash),
  ).length;
  const invalidPbkdf2Count = googleActiveUsers.filter(
    (user) => user.passwordHash !== null && !CANONICAL_PBKDF2_HASH.test(user.passwordHash),
  ).length;

  const googleDuplicateIdGroups = countDuplicateGroups(googleUsers.map((user) => user.id || null));
  const supabaseDuplicateIdGroups = countDuplicateGroups(supabaseUsers.map((user) => user.id));
  const googleDuplicateEmailGroups = countDuplicateEmailGroups(googleUsers.map((user) => user.email));
  const supabaseDuplicateEmailGroups = countDuplicateEmailGroups(supabaseUsers.map((user) => user.email));

  const migrationReady = googleActiveUsers.length === EXPECTED_ACTIVE_USER_COUNT
    && activeSupabaseUsers.length === EXPECTED_ACTIVE_USER_COUNT
    && matchedById === EXPECTED_ACTIVE_USER_COUNT
    && googleActiveMissingInSupabase === 0
    && supabaseActiveMissingInGoogle === 0
    && roleMismatchCount === 0
    && organizationMismatchCount === 0
    && googleAmbiguousActiveUsers === 0
    && googleCredentialsPresent === EXPECTED_ACTIVE_USER_COUNT
    && googleCredentialsMissing === 0
    && validPbkdf2Count === EXPECTED_ACTIVE_USER_COUNT
    && invalidPbkdf2Count === 0
    && googleDuplicateIdGroups === 0
    && supabaseDuplicateIdGroups === 0
    && googleDuplicateEmailGroups === 0
    && supabaseDuplicateEmailGroups === 0
    && authCredentialsUserIdUnique
    && existingAuthCredentialsCount === 0;

  return {
    googleTotalUsers: googleUsers.length,
    googleActiveUsers: googleActiveUsers.length,
    googleAmbiguousActiveUsers,
    supabaseActiveUsers: activeSupabaseUsers.length,
    matchedById,
    googleActiveMissingInSupabase,
    supabaseActiveMissingInGoogle,
    roleMismatchCount,
    organizationMismatchCount,
    googleCredentialsPresent,
    googleCredentialsMissing,
    googleMustChangePasswordFieldPresent: googleActiveUsers.filter((user) => user.hasMustChangePassword).length,
    validPbkdf2Count,
    invalidPbkdf2Count,
    googleDuplicateIdGroups,
    supabaseDuplicateIdGroups,
    googleDuplicateEmailGroups,
    supabaseDuplicateEmailGroups,
    existingAuthCredentialsCount,
    authCredentialsUserIdUnique,
    migrationReady,
  };
}

export async function runAuthCredentialMigrationPreflight(): Promise<AuthCredentialMigrationPreflight> {
  const [googleRows, supabaseUsers] = await Promise.all([
    readGoogleAuthUsersForCredentialPreflight(),
    readSupabaseUsers(),
  ]);
  const [existingAuthCredentialsCount, authCredentialsUserIdUnique] = await Promise.all([
    readExistingCredentialCount(),
    readAuthCredentialsUserIdUniqueness(),
  ]);
  return buildAuthCredentialMigrationPreflight(
    googleRows,
    supabaseUsers,
    existingAuthCredentialsCount,
    authCredentialsUserIdUnique,
  );
}
