import {lgsPortalScope} from './lgsTeacherScope.js';
import type {Subject} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

export async function readSubjects(sessionUserId: string): Promise<Subject[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const {data, error} = await lgsPortalScope(getSupabaseServerClient()
    .from('subjects')
    .select('id,organization_id,name,code,is_active'))
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .order('id')
    .limit(100);

  if (error) {
    throw new Error('Subjects read failed.');
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code ?? '',
    colorHex: '#2563EB',
    isCustom: false,
  }));
}

export const readShadowSubjects = readSubjects;
