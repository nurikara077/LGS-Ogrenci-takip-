import {AsyncLocalStorage} from 'node:async_hooks';
import {getSupabaseServerClient} from './supabase.js';

export type SupabaseActorRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type SupabaseActor = {
  id: string;
  organizationId: string;
  role: SupabaseActorRole;
  isActive: true;
};

type SupabaseUserRow = {
  id: unknown;
  organization_id: unknown;
  role: unknown;
  is_active: unknown;
};

export type SupabaseActorDiagnostic = {
  found: boolean;
  role: string | null;
  active: boolean | null;
  organizationPresent: boolean;
  rejectionReason:
    | 'NOT_FOUND'
    | 'INACTIVE'
    | 'ORGANIZATION_MISSING'
    | 'ROLE_INVALID'
    | 'ADMIN_ROLE_MISMATCH'
    | 'NONE';
};

export class SupabaseActorAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseActorAuthenticationError';
  }
}

export async function diagnoseSupabaseActor(sessionUserId: string): Promise<SupabaseActorDiagnostic> {
  const userId = sessionUserId.trim();
  if (!userId) {
    return {
      found: false,
      role: null,
      active: null,
      organizationPresent: false,
      rejectionReason: 'NOT_FOUND',
    };
  }

  const {data, error} = await getSupabaseServerClient()
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error('Supabase actor lookup failed.');
  if (!data) {
    return {
      found: false,
      role: null,
      active: null,
      organizationPresent: false,
      rejectionReason: 'NOT_FOUND',
    };
  }

  const row = data as SupabaseUserRow;
  if (row.id !== userId) {
    return {
      found: false,
      role: typeof row.role === 'string' ? row.role : null,
      active: typeof row.is_active === 'boolean' ? row.is_active : null,
      organizationPresent: typeof row.organization_id === 'string' && Boolean(row.organization_id.trim()),
      rejectionReason: 'NOT_FOUND',
    };
  }

  const role = typeof row.role === 'string' ? row.role : null;
  const active = typeof row.is_active === 'boolean' ? row.is_active : null;
  const organizationPresent = typeof row.organization_id === 'string' && Boolean(row.organization_id.trim());
  const rejectionReason = row.is_active !== true
    ? 'INACTIVE'
    : !organizationPresent
      ? 'ORGANIZATION_MISSING'
      : role !== 'ADMIN' && role !== 'TEACHER' && role !== 'STUDENT'
        ? 'ROLE_INVALID'
        : role !== 'ADMIN'
          ? 'ADMIN_ROLE_MISMATCH'
          : 'NONE';

  return {found: true, role, active, organizationPresent, rejectionReason};
}

// Cache only inside one HTTP request; every new request rechecks current permissions.
const actorRequestScope = new AsyncLocalStorage<Map<string, Promise<SupabaseActor>>>();
export function withSupabaseActorRequest<T>(operation: () => T): T {
  return actorRequestScope.run(new Map(), operation);
}
export function requireSupabaseActor(sessionUserId: string): Promise<SupabaseActor> {
  const scope = actorRequestScope.getStore();
  const id = sessionUserId.trim();
  if (!scope) return loadSupabaseActor(id);
  const existing = scope.get(id);
  if (existing) return existing;
  const pending = loadSupabaseActor(id);
  scope.set(id, pending);
  return pending;
}
async function loadSupabaseActor(sessionUserId: string): Promise<SupabaseActor> {
  const userId = sessionUserId.trim();
  if (!userId) {
    throw new SupabaseActorAuthenticationError('Authenticated session required.');
  }

  const {data, error} = await getSupabaseServerClient()
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error('Supabase actor lookup failed.');
  if (!data) throw new SupabaseActorAuthenticationError('Authenticated user was not found.');

  const row = data as SupabaseUserRow;
  if (row.id !== userId) {
    throw new SupabaseActorAuthenticationError('Authenticated user was not found.');
  }
  if (row.is_active !== true) {
    throw new SupabaseActorAuthenticationError('Authenticated user is inactive.');
  }
  if (typeof row.organization_id !== 'string' || !row.organization_id.trim()) {
    throw new SupabaseActorAuthenticationError('Authenticated user has no organization.');
  }
  if (row.role !== 'ADMIN' && row.role !== 'TEACHER' && row.role !== 'STUDENT') {
    throw new SupabaseActorAuthenticationError('Authenticated user has an invalid role.');
  }

  return {
    id: userId,
    organizationId: row.organization_id,
    role: row.role,
    isActive: true,
  };
}

export async function requireSupabaseAdminActor(sessionUserId: string): Promise<SupabaseActor> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'ADMIN') {
    throw new SupabaseActorAuthenticationError('ADMIN role required.');
  }
  return actor;
}
