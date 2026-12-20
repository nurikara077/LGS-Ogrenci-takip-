import {readEffectiveTeacherSchoolAccess} from './teacherSchoolAccess.js';
import {isEducationLevel, type EducationLevel} from '../../src/utils/educationLevel.js';
import {getSupabaseServerClient, validateStagingSupabaseConfiguration} from './supabase.js';
import type {SupabaseActor} from './supabaseActor.js';

export function isEducationLevelSelectionEnabled(): boolean {
  if (process.env.EDUCATION_LEVEL_SELECTION_ENABLED !== 'true'
    || process.env.VERCEL !== '1'
    || process.env.VERCEL_ENV !== 'preview'
    || process.env.TEACHER_SCHOOL_PORTAL_PREVIEW === '1'
    || process.env.VERCEL_TARGET_ENV !== 'preview') return false;
  try {
    validateStagingSupabaseConfiguration();
    return true;
  } catch {
    return false;
  }
}

export async function listEducationLevelAccess(actor: SupabaseActor): Promise<EducationLevel[]> {
  if (actor.role === 'TEACHER') {
    return (await readEffectiveTeacherSchoolAccess(actor.id)).allowedLevels;
  }
  const {data, error} = await getSupabaseServerClient()
    .from('user_education_level_access')
    .select('education_level')
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .is('revoked_at', null)
    .order('education_level');
  if (error || !Array.isArray(data)) throw new Error('Education level access could not be verified.');

  const levels: EducationLevel[] = [];
  for (const row of data) {
    if (!isEducationLevel(row.education_level)) throw new Error('Unexpected education level.');
    levels.push(row.education_level);
  }
  if (actor.role !== 'STUDENT' || !levels.length) return levels;
  const profiles = await getSupabaseServerClient().from('students')
    .select('education_level')
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .eq('is_active', true);
  if (profiles.error || !Array.isArray(profiles.data)) throw new Error('Student scope unavailable.');
  return levels.filter(level =>
    profiles.data!.filter(profile => profile.education_level === level).length === 1
  );
}
