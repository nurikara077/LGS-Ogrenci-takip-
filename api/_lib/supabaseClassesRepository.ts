import type {Class} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';

export async function readShadowClasses(): Promise<Class[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .select('id,organization_id,name,grade_level,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) throw new Error('Classes read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    gradeLevel: row.grade_level ?? 0,
    academicYear: '',
  }));
}
