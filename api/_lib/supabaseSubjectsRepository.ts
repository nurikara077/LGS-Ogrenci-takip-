import type {Subject} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';

// Schema: src/db/schema.sql. Tenant-specific subjects require verified tenant scope.
export async function readSharedSubjects(): Promise<Subject[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('subjects')
    .select('id,name,code,color_hex,is_custom')
    .is('institution_id', null)
    .order('id')
    .limit(100);

  if (error) throw new Error('Subjects read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    colorHex: row.color_hex,
    isCustom: row.is_custom,
  }));
}
