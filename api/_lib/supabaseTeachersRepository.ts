import {getSupabaseServerClient} from './supabase.js';
import type {ComparableTeacher} from './compareTeachers.js';

export async function readShadowTeachers(): Promise<ComparableTeacher[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,branch_subject_id,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) throw new Error('Teachers read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    branchSubjectId: row.branch_subject_id ?? '',
  }));
}
