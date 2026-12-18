import {getSupabaseServerClient, validateStagingSupabaseConfiguration} from './supabase.js';
import {requireSupabaseActor, SupabaseActorAuthenticationError} from './supabaseActor.js';
import {
  SCHOOL_LEVELS, resolveTeacherAccountSchoolScope, type SchoolLevel,
  type ScopeClass, type ScopeStudent, type ScopeSubject, type ScopeTeacher,
  type ScopeClassRelation, type ScopeStudentRelation,
} from '../../src/utils/schoolLevelScope.js';

const PAGE_SIZE = 100;
const CHUNK_SIZE = 75;

/** Never enable this experimental metadata endpoint on a production deployment. */
export function isTeacherSchoolAccessPreviewEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'preview' || env.VERCEL_TARGET_ENV !== 'preview') return false;
  try {
    validateStagingSupabaseConfiguration(env);
    return true;
  } catch {
    return false;
  }
}

export type TeacherSchoolAccess = {
  assignedLevels: SchoolLevel[];
  grantedLevels: SchoolLevel[];
  allowedLevels: SchoolLevel[];
  defaultLevel: SchoolLevel | null;
  status: 'READY' | 'NO_ASSIGNMENTS' | 'ACCESS_SYNC_REQUIRED' | 'UNCLASSIFIED_STUDENTS';
};

export function summarizeTeacherSchoolAccess(
  assigned: readonly SchoolLevel[],
  granted: readonly SchoolLevel[],
  unclassifiedStudentCount: number,
): TeacherSchoolAccess {
  const assignedLevels = SCHOOL_LEVELS.filter(level => assigned.includes(level));
  const grantedLevels = SCHOOL_LEVELS.filter(level => granted.includes(level));
  const matches = assignedLevels.length === grantedLevels.length
    && assignedLevels.every(level => grantedLevels.includes(level));
  // Never open a portal from a manually granted level alone or stale grants.
  // Until the reconciliation mechanism is installed the inconsistent account
  // is blocked, not silently routed to a different school.
  const status: TeacherSchoolAccess['status'] = !matches ? 'ACCESS_SYNC_REQUIRED'
    : unclassifiedStudentCount > 0 ? 'UNCLASSIFIED_STUDENTS'
      : assignedLevels.length === 0 ? 'NO_ASSIGNMENTS' : 'READY';
  const allowedLevels = status === 'READY' ? assignedLevels : [];
  return {assignedLevels, grantedLevels, allowedLevels, defaultLevel: allowedLevels[0] ?? null, status};
}

type Row = Record<string, unknown>;
type QueryResponse = {data: unknown; error: unknown};
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid school scope row.');
  return value as Row;
}
function requiredString(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Invalid school scope field.');
  return value;
}
function level(value: unknown): SchoolLevel {
  if (value === 'MIDDLE_SCHOOL' || value === 'HIGH_SCHOOL') return value;
  throw new Error('Invalid education level.');
}
function active(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Invalid active flag.');
  return value;
}

function org(value: unknown, expected: string): string {
  if (value !== expected) throw new Error('School scope organization mismatch.');
  return expected;
}
function grade(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error('Invalid grade level.');
  return value;
}
function relationType(value: unknown): ScopeStudentRelation['relationType'] {
  if (value === 'PRIVATE_TUTOR' || value === 'INSTITUTIONAL') return value;
  throw new Error('Invalid teacher/student relation.');
}
function unique(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}
async function readPages<T>(read: (from: number, to: number) => PromiseLike<QueryResponse>, parse: (data: Row) => T): Promise<T[]> {
  const items: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await read(offset, offset + PAGE_SIZE - 1);
    if (result.error || !Array.isArray(result.data)) throw new Error('School scope read failed.');
    items.push(...result.data.map(value => parse(row(value))));
    if (result.data.length < PAGE_SIZE) return items;
  }
}
async function readByIds<T>(ids: readonly string[], read: (ids: string[], from: number, to: number) => PromiseLike<QueryResponse>, parse: (data: Row) => T): Promise<T[]> {
  const items: T[] = [];
  const sorted = unique(ids);
  for (let offset = 0; offset < sorted.length; offset += CHUNK_SIZE) {
    const chunk = sorted.slice(offset, offset + CHUNK_SIZE);
    items.push(...await readPages((from, to) => read(chunk, from, to), parse));
  }
  return items;
}

/**
 * The database is the single authorization source. This metadata is based on
 * one snapshot of active assignments, not on historical manual grants.
 */
export async function readEffectiveTeacherSchoolAccess(sessionUserId: string): Promise<TeacherSchoolAccess> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') throw new SupabaseActorAuthenticationError('Teacher account required.');
  const {data, error} = await getSupabaseServerClient().rpc('education_teacher_school_access', {
    p_org: actor.organizationId, p_actor: actor.id,
  });
  if (error) throw new Error('School scope read failed.');
  const result = row(data);
  const parseLevels = (value: unknown): SchoolLevel[] => {
    if (!Array.isArray(value)) throw new Error('Invalid school scope response.');
    return value.map(level);
  };
  const assigned = parseLevels(result.assignedLevels);
  const granted = parseLevels(result.grantedLevels);
  const allowed = parseLevels(result.allowedLevels);
  const summary = summarizeTeacherSchoolAccess(assigned, assigned, 0);
  const same = (a: SchoolLevel[], b: SchoolLevel[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  if (!same(assigned, summary.assignedLevels) || !same(granted, assigned)
    || !same(allowed, assigned) || result.defaultLevel !== summary.defaultLevel || result.status !== summary.status) {
    throw new Error('Inconsistent school scope response.');
  }
  return summary;
}

/**
 * Legacy diagnostic projection (not used to authorize or route).
 * Fresh, read-only server projection for a single authenticated teacher.
 * Uses strict explicit levels in the staging schema and never consumes IDs
 * or permissions sent by the browser. Supports multiple profiles per account.
 * This endpoint returns metadata only, not authorization for any data action.
 */
export async function readTeacherSchoolAccess(sessionUserId: string): Promise<TeacherSchoolAccess> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') throw new SupabaseActorAuthenticationError('Teacher account required.');
  const organizationId = actor.organizationId;
  const db = getSupabaseServerClient();
  const teachers = await readPages((from, to) => db.from('teachers')
    .select('id,organization_id,user_id,is_active,education_level')
    .eq('organization_id', organizationId).eq('user_id', actor.id).eq('is_active', true)
    .order('id').range(from, to), (item): ScopeTeacher => {
    if (item.user_id !== actor.id) throw new Error('School scope teacher mismatch.');
    return {id: requiredString(item.id), organizationId: org(item.organization_id, organizationId),
      isActive: active(item.is_active), educationLevel: level(item.education_level)};
  });
  const teacherIds = teachers.filter(teacher => teacher.isActive).map(teacher => teacher.id);
  const grantRead = readPages((from, to) => db.from('user_education_level_access')
    .select('user_id,organization_id,education_level,revoked_at')
    .eq('organization_id', organizationId).eq('user_id', actor.id).is('revoked_at', null)
    .order('education_level').range(from, to), item => {
      if (item.user_id !== actor.id || item.revoked_at !== null) throw new Error('School scope access mismatch.');
      org(item.organization_id, organizationId);
      return level(item.education_level);
    });
  const [classRelations, studentRelations, granted] = await Promise.all([
    readByIds(teacherIds, (ids, from, to) => db.from('teacher_class_relations')
      .select('id,organization_id,teacher_id,class_id,subject_id,education_level,is_active')
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('teacher_id', ids).order('id').range(from, to), (item): ScopeClassRelation => ({
      teacherId: requiredString(item.teacher_id), organizationId: org(item.organization_id, organizationId),
      classId: requiredString(item.class_id), subjectId: requiredString(item.subject_id),
      educationLevel: level(item.education_level), isActive: active(item.is_active),
    })),
    readByIds(teacherIds, (ids, from, to) => db.from('teacher_student_relations')
      .select('id,organization_id,teacher_id,student_id,relation_type,education_level,is_active')
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('teacher_id', ids).order('id').range(from, to), (item): ScopeStudentRelation => ({
      teacherId: requiredString(item.teacher_id), organizationId: org(item.organization_id, organizationId),
      studentId: requiredString(item.student_id), relationType: relationType(item.relation_type),
      educationLevel: level(item.education_level), isActive: active(item.is_active),
    })),
    grantRead,
  ]);
  // A malformed/foreign row cannot expand the next queries' target set.
  const allowedTeacherIds = new Set(teacherIds);
  const activeClassRelations = classRelations.filter(item => item.isActive && allowedTeacherIds.has(item.teacherId));
  const activeStudentRelations = studentRelations.filter(item => item.isActive && allowedTeacherIds.has(item.teacherId));
  const classIds = unique(activeClassRelations.map(item => item.classId));
  const subjectIds = unique(activeClassRelations.map(item => item.subjectId));
  const studentIds = unique(activeStudentRelations.map(item => item.studentId));
  type StudentRow = ScopeStudent & {userId: string};
  const parseStudent = (item: Row): StudentRow => ({
    id: requiredString(item.id), userId: requiredString(item.user_id),
    organizationId: org(item.organization_id, organizationId),
    classId: item.class_id === null ? null : requiredString(item.class_id),
    educationLevel: level(item.education_level), isActive: active(item.is_active),
  });
  const studentColumns = 'id,user_id,organization_id,class_id,education_level,is_active';
  const [classStudents, directStudents, subjects] = await Promise.all([
    readByIds(classIds, (ids, from, to) => db.from('students').select(studentColumns)
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('class_id', ids).order('id').range(from, to), parseStudent),
    readByIds(studentIds, (ids, from, to) => db.from('students').select(studentColumns)
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('id', ids).order('id').range(from, to), parseStudent),
    readByIds(subjectIds, (ids, from, to) => db.from('subjects')
      .select('id,organization_id,education_level,is_active')
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('id', ids).order('id').range(from, to), (item): ScopeSubject => ({
      id: requiredString(item.id), organizationId: org(item.organization_id, organizationId),
      educationLevel: level(item.education_level), isActive: active(item.is_active),
    })),
  ]);
  const classIdSet = new Set(classIds);
  const studentIdSet = new Set(studentIds);
  const studentRows = [...new Map([...classStudents.filter(item => item.classId && classIdSet.has(item.classId)),
    ...directStudents.filter(item => studentIdSet.has(item.id))]
    .filter(item => item.isActive).map(item => [item.id, item])).values()];
  const allClassIds = unique([...classIds, ...studentRows.flatMap(item => item.classId ? [item.classId] : [])]);
  const [classes, accounts] = await Promise.all([
    readByIds(allClassIds, (ids, from, to) => db.from('classes')
      .select('id,organization_id,grade_level,education_level,is_active')
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('id', ids).order('id').range(from, to), (item): ScopeClass => ({
      id: requiredString(item.id), organizationId: org(item.organization_id, organizationId),
      gradeLevel: grade(item.grade_level), educationLevel: level(item.education_level), isActive: active(item.is_active),
    })),
    readByIds(studentRows.map(item => item.userId), (ids, from, to) => db.from('users')
      .select('id,organization_id,role,is_active')
      .eq('organization_id', organizationId).eq('is_active', true).eq('role', 'STUDENT')
      .in('id', ids).order('id').range(from, to), item => {
      org(item.organization_id, organizationId);
      if (item.role !== 'STUDENT' || item.is_active !== true) throw new Error('School scope student account mismatch.');
      return requiredString(item.id);
    }),
  ]);
  const activeStudentAccounts = new Set(accounts);
  const scope = resolveTeacherAccountSchoolScope({
    teachers, classes, subjects,
    students: studentRows.filter(item => activeStudentAccounts.has(item.userId)),
    classRelations: activeClassRelations, studentRelations: activeStudentRelations,
  });
  return summarizeTeacherSchoolAccess(scope.allowedLevels, granted, scope.unclassifiedStudentIds.length);
}
