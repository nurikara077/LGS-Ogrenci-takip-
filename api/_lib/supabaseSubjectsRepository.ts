import type {Subject} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';

// Temporary shadow-read scope: session supplies only a user ID, not an organization.
// Production schema and kurum-1 were verified in Supabase SQL Editor.
export async function readShadowSubjects(): Promise<Subject[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('subjects')
    .select('id,organization_id,name,code,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) {
    console.error({code: error.code, message: error.message});
    throw new Error('Subjects read failed.');
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code ?? '',
    // Presentation defaults only; these columns do not exist in production.
    colorHex: '#2563EB',
    isCustom: false,
  }));
}
