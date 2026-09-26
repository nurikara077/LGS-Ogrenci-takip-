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

export class SupabaseActorAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseActorAuthenticationError';
  }
}

export async function requireSupabaseActor(sessionUserId: string): Promise<SupabaseActor> {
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
