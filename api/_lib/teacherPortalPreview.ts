import {getSupabaseServerClient, productionSchoolPortalEnabled} from './supabase.js';
import {requireSupabaseActor, SupabaseActorAuthenticationError} from './supabaseActor.js';
import {isTeacherSchoolAccessPreviewEnabled} from './teacherSchoolAccess.js';
import {parseTeacherPortalSnapshot,type TeacherPortalSnapshot} from '../../src/utils/teacherSchoolPortal.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';

export function isTeacherPortalPreviewEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return productionSchoolPortalEnabled(env) || (env.TEACHER_SCHOOL_PORTAL_PREVIEW === '1' && isTeacherSchoolAccessPreviewEnabled(env));
}
export async function readTeacherPortalPreview(sessionUserId: string, level: SchoolLevel | null, studentId?:string):Promise<TeacherPortalSnapshot> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') throw new SupabaseActorAuthenticationError('Teacher required.');
  const {data,error} = await getSupabaseServerClient().rpc(studentId?'education_teacher_student_detail':'education_teacher_portal_students_preview', {
    p_org: actor.organizationId, p_actor:actor.id, p_level:level,...(studentId?{p_student:studentId}:{}),
  });
  if (studentId && error?.code === 'PGRST202') return readTeacherPortalPreview(sessionUserId,level);
  if (error?.code === '42501') throw new SupabaseActorAuthenticationError('School access denied.');
  if (error) throw new Error('Portal read failed.');
  return parseTeacherPortalSnapshot(data,level,studentId);
}
