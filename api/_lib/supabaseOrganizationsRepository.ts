import type {Organization} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';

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
