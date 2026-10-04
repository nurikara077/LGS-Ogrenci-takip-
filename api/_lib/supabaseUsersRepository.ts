import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseTeacherUserSummary} from './teacherDirectoryTypes.js';

export async function readShadowUsers(): Promise<SupabaseTeacherUserSummary[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('users')
    .select('id,organization_id,email,display_name,role,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(200);

  if (error) throw new Error('Users read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    email: row.email ?? '',
    displayName: row.display_name,
    role: row.role,
  }));
}
