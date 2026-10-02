import type {Organization} from '../../src/types.js';
import {requireSupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function mapSupabaseOrganization(row: unknown): Organization {
  if (!isRecord(row)
    || typeof row.id !== 'string'
    || typeof row.name !== 'string') {
    throw new Error('Supabase organizations row is invalid.');
  }

  return {
    id: row.id,
    name: row.name,
    code: typeof row.code === 'string' ? row.code : '',
    ...(typeof row.logo_url === 'string' ? {logoUrl: row.logo_url} : {}),
    ...(typeof row.created_at === 'string' ? {createdAt: row.created_at} : {createdAt: ''}),
  };
}

export async function listSupabaseOrganizations(sessionUserId: string): Promise<Organization[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const {data, error} = await getSupabaseServerClient()
    .from('organizations')
    .select('id,name,code,logo_url,created_at,updated_at')
    .eq('id', actor.organizationId)
    .order('id');

  if (error || !Array.isArray(data)) throw new Error('Supabase organizations read failed.');
  return data.map(mapSupabaseOrganization);
}

export async function readShadowOrganization(): Promise<Organization | null> {
  const {data, error} = await getSupabaseServerClient()
    .from('organizations')
    .select('id,name,code,logo_url,created_at,updated_at')
    .eq('id', 'kurum-1')
    .maybeSingle();

  if (error) throw new Error('Organization read failed.');
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    code: data.code ?? '',
    logoUrl: data.logo_url ?? undefined,
    createdAt: data.created_at,
  };
}
