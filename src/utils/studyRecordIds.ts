export const SUPABASE_STUDY_RECORD_ID_PREFIX = 'supabase-study-';

export function createSupabaseStudyRecordId(): string {
  return `${SUPABASE_STUDY_RECORD_ID_PREFIX}${crypto.randomUUID()}`;
}

export function isSupabaseStudyRecordId(id: string): boolean {
  return id.startsWith(SUPABASE_STUDY_RECORD_ID_PREFIX);
}
