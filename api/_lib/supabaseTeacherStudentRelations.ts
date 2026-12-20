import {lgsPortalScope} from './lgsTeacherScope.js';
import {lgsTeacherScope} from './lgsTeacherScope.js';
import {createHash, randomUUID} from 'node:crypto';
import type {DataManagementOperation, DataManagementPreview, DataManagementResult, TeacherStudentRelation} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

const RELATION_COLUMNS = 'id,organization_id,teacher_id,student_id,relation_type,is_active';
const PAGE_SIZE = 100;

export type AuthorizedTeacherStudentScope = {
  relations: TeacherStudentRelation[];
  teacherProfile?: {
    id: string;
    organizationId: string;
    userId: string;
    branchSubjectId: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toRelation(value: unknown, organizationId: string): TeacherStudentRelation {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || value.organization_id !== organizationId
    || typeof value.teacher_id !== 'string'
    || typeof value.student_id !== 'string'
    || (value.relation_type !== 'PRIVATE_TUTOR' && value.relation_type !== 'INSTITUTIONAL')
    || typeof value.is_active !== 'boolean') {
    throw new Error('Supabase returned an invalid teacher-student relation.');
  }
  return {
    id: value.id,
    organizationId,
    teacherId: value.teacher_id,
    studentId: value.student_id,
    relationType: value.relation_type,
    isActive: value.is_active,
  };
}

async function currentTeacherProfile(
  actor: SupabaseActor,
): Promise<AuthorizedTeacherStudentScope['teacherProfile']> {
  const {data, error} = await lgsTeacherScope(getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,is_active,branch_subject_id'))
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Teacher profile lookup failed.');
  if (!isRecord(data) || typeof data.id !== 'string'
    || data.organization_id !== actor.organizationId
    || data.user_id !== actor.id
    || data.is_active !== true) return undefined;
  return {
    id: data.id,
    organizationId: actor.organizationId,
    userId: actor.id,
    branchSubjectId: typeof data.branch_subject_id === 'string' ? data.branch_subject_id : '',
  };
}

async function currentStudentId(actor: SupabaseActor): Promise<string | undefined> {
  const {data, error} = await lgsPortalScope(getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,is_active'))
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Student profile lookup failed.');
  if (!isRecord(data) || typeof data.id !== 'string'
    || data.organization_id !== actor.organizationId
    || data.user_id !== actor.id
    || data.is_active !== true) return undefined;
  return data.id;
}

async function relationsForActor(
  actor: SupabaseActor,
  teacherProfile?: AuthorizedTeacherStudentScope['teacherProfile'],
): Promise<TeacherStudentRelation[]> {
  const supabase = getSupabaseServerClient();
  let teacherId = teacherProfile?.id;
  let studentId: string | undefined;
  if (actor.role === 'TEACHER' && !teacherId) {
    teacherId = (await currentTeacherProfile(actor))?.id;
  }
  if (actor.role === 'STUDENT') studentId = await currentStudentId(actor);
  if ((actor.role === 'TEACHER' && !teacherId) || (actor.role === 'STUDENT' && !studentId)) return [];

  const rows: TeacherStudentRelation[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from('teacher_student_relations')
      .select(RELATION_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (teacherId) query = query.eq('teacher_id', teacherId);
    if (studentId) query = query.eq('student_id', studentId);
    const {data, error} = await query;
    if (error) throw new Error('Teacher-student relation lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher-student relation list.');
    rows.push(...data.map((row: unknown) => toRelation(row, actor.organizationId)));
    if (data.length < PAGE_SIZE) return rows;
  }
}

export async function listAuthorizedTeacherStudentRelations(
  sessionUserId: string,
): Promise<TeacherStudentRelation[]> {
  return (await getAuthorizedTeacherStudentScope(await requireSupabaseActor(sessionUserId))).relations;
}

export async function getAuthorizedTeacherStudentScope(
  actor: SupabaseActor,
): Promise<AuthorizedTeacherStudentScope> {
  const teacherProfile = actor.role === 'TEACHER' ? await currentTeacherProfile(actor) : undefined;
  return {
    relations: await relationsForActor(actor, teacherProfile),
    teacherProfile,
  };
}

async function requireRelationTargets(
  actor: SupabaseActor,
  teacherId: string,
  studentId: string,
  relationType: TeacherStudentRelation['relationType'],
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const {data: teacher, error: teacherError} = await supabase
    .from('teachers')
    .select('id,organization_id,user_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherError) throw new Error('Teacher profile lookup failed.');
  if (!isRecord(teacher) || teacher.id !== teacherId
    || teacher.organization_id !== actor.organizationId
    || typeof teacher.user_id !== 'string'
    || teacher.is_active !== true) {
    throw new Error('Active teacher was not found in the ADMIN organization.');
  }

  const {data: teacherUser, error: teacherUserError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', teacher.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherUserError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(teacherUser) || teacherUser.id !== teacher.user_id
    || teacherUser.organization_id !== actor.organizationId
    || teacherUser.role !== 'TEACHER'
    || teacherUser.is_active !== true) {
    throw new Error('Active teacher was not found in the ADMIN organization.');
  }

  const {data: student, error: studentError} = await supabase
    .from('students')
    .select('id,organization_id,is_active,class_id')
    .eq('id', studentId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (studentError) throw new Error('Student profile lookup failed.');
  if (!isRecord(student) || student.id !== studentId
    || student.organization_id !== actor.organizationId
    || student.is_active !== true
    || (relationType === 'PRIVATE_TUTOR' && student.class_id !== null)) {
    throw new Error('Student was not found in the ADMIN organization.');
  }
}

export async function createTeacherStudentRelation(
  sessionUserId: string,
  input: Pick<TeacherStudentRelation, 'teacherId' | 'studentId' | 'relationType'>,
): Promise<TeacherStudentRelation> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const teacherId = input.teacherId.trim();
  const studentId = input.studentId.trim();
  const relationType = input.relationType;
  if (!teacherId || !studentId) throw new Error('teacherId and studentId are required.');
  if (relationType !== 'PRIVATE_TUTOR' && relationType !== 'INSTITUTIONAL') {
    throw new Error('relationType is invalid.');
  }
  await requireRelationTargets(actor, teacherId, studentId, relationType);

  const supabase = getSupabaseServerClient();
  if (relationType === 'PRIVATE_TUTOR') {
    const {data: existing, error: duplicateError} = await supabase
      .from('teacher_student_relations')
      .select('id')
      .eq('organization_id', actor.organizationId)
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .eq('relation_type', relationType)
      .eq('is_active', true)
      .maybeSingle();
    if (duplicateError) throw new Error('Teacher-student relation duplicate check failed.');
    if (existing) throw new Error('An active private tutor relation already exists.');
  }

  const id = `tsr-${randomUUID()}`;
  const {data, error} = await supabase
    .from('teacher_student_relations')
    .insert({
      id,
      organization_id: actor.organizationId,
      teacher_id: teacherId,
      student_id: studentId,
      relation_type: relationType,
      is_active: true,
    })
    .select(RELATION_COLUMNS)
    .single();
  if (error) throw new Error('Teacher-student relation create failed.');
  return toRelation(data, actor.organizationId);
}

export async function updateTeacherStudentRelation(
  sessionUserId: string,
  relationId: string,
  updates: Pick<Partial<TeacherStudentRelation>, 'isActive' | 'relationType'>,
): Promise<TeacherStudentRelation> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = relationId.trim();
  if (!id) throw new Error('relationId is required.');
  const values: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (updates.isActive !== undefined) values.is_active = updates.isActive;
  if (updates.relationType !== undefined) {
    if (updates.relationType !== 'PRIVATE_TUTOR' && updates.relationType !== 'INSTITUTIONAL') {
      throw new Error('relationType is invalid.');
    }
    values.relation_type = updates.relationType;
  }
  if (Object.keys(values).length === 1) throw new Error('No supported relation fields were provided.');

  const {data, error} = await getSupabaseServerClient()
    .from('teacher_student_relations')
    .update(values)
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .select(RELATION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error('Teacher-student relation update failed.');
  if (!data) throw new Error('Teacher-student relation was not found in the ADMIN organization.');
  return toRelation(data, actor.organizationId);
}

export async function deactivateTeacherStudentRelation(
  sessionUserId: string,
  relationId: string,
): Promise<TeacherStudentRelation> {
  return updateTeacherStudentRelation(sessionUserId, relationId, {isActive: false});
}

const RELATION_OPERATIONS = new Set<DataManagementOperation>([
  'INSTITUTIONAL_RELATIONS_BY_TEACHER',
  'INSTITUTIONAL_RELATIONS_ALL',
  'INSTITUTIONAL_RELATION_BY_ID',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS',
]);

const EMPTY_PROTECTED_RECORDS = {
  users: 0,
  teachers: 0,
  students: 0,
  classes: 0,
  organizations: 0,
  subjects: 0,
  resources: 0,
  resourceTopics: 0,
  teacherClassRelations: 0,
  studentResourceAssignments: 0,
};

function cleanupTargets(
  rows: TeacherStudentRelation[],
  operation: DataManagementOperation,
  options: {teacherId?: string; relationId?: string; studentIds?: string[]},
): TeacherStudentRelation[] {
  const studentIds = new Set(options.studentIds ?? []);
  return rows.filter((row) => {
    if (!row.isActive || row.relationType !== 'INSTITUTIONAL') return false;
    if (operation === 'INSTITUTIONAL_RELATIONS_BY_TEACHER') return row.teacherId === options.teacherId;
    if (operation === 'INSTITUTIONAL_RELATION_BY_ID') {
      return row.id === options.relationId && (!options.teacherId || row.teacherId === options.teacherId);
    }
    if (operation === 'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS') {
      return row.teacherId === options.teacherId && studentIds.has(row.studentId);
    }
    return operation === 'INSTITUTIONAL_RELATIONS_ALL';
  });
}

function cleanupPreview(
  actor: SupabaseActor,
  operation: DataManagementOperation,
  rows: TeacherStudentRelation[],
  options: {teacherId?: string; relationId?: string; studentIds?: string[]},
): DataManagementPreview {
  const targets = cleanupTargets(rows, operation, options);
  const privateCount = rows.filter((row) => row.isActive && row.relationType === 'PRIVATE_TUTOR').length;
  const identity = [operation, actor.organizationId, options.teacherId ?? '', options.relationId ?? '',
    ...(options.studentIds ?? []).slice().sort(), ...targets.map((row) => row.id).sort()].join('|');
  const planToken = createHash('sha256').update(identity).digest('hex');
  return {
    operation,
    organizationId: actor.organizationId,
    teacherId: options.teacherId,
    relationId: options.relationId,
    studentIds: options.studentIds,
    targetCount: targets.length,
    protectedPrivateTutorCount: privateCount,
    protectedRecords: EMPTY_PROTECTED_RECORDS,
    planToken,
  };
}

export async function previewTeacherStudentRelationCleanup(
  sessionUserId: string,
  operation: DataManagementOperation,
  options: {teacherId?: string; relationId?: string; studentIds?: string[]},
): Promise<DataManagementPreview> {
  if (!RELATION_OPERATIONS.has(operation)) throw new Error('Unsupported relation cleanup operation.');
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const rows = await relationsForActor(actor);
  if (operation !== 'INSTITUTIONAL_RELATIONS_ALL') {
    if (operation === 'INSTITUTIONAL_RELATION_BY_ID' && !options.relationId?.trim()) {
      throw new Error('relationId is required.');
    }
    if (operation !== 'INSTITUTIONAL_RELATION_BY_ID' || options.teacherId) {
      const teacherId = options.teacherId?.trim();
      if (!teacherId) throw new Error('teacherId is required.');
      const {data: teacher, error} = await getSupabaseServerClient()
        .from('teachers')
        .select('id')
        .eq('id', teacherId)
        .eq('organization_id', actor.organizationId)
        .maybeSingle();
      if (error) throw new Error('Teacher profile lookup failed.');
      if (!isRecord(teacher) || teacher.id !== teacherId) {
        throw new Error('Teacher profile was not found in the ADMIN organization.');
      }
    }
  }
  return cleanupPreview(actor, operation, rows, options);
}

export async function executeTeacherStudentRelationCleanup(
  sessionUserId: string,
  operation: DataManagementOperation,
  confirmation: string,
  planToken: string,
  options: {teacherId?: string; relationId?: string; studentIds?: string[]},
): Promise<DataManagementResult> {
  const expectedConfirmations: Partial<Record<DataManagementOperation, string>> = {
    INSTITUTIONAL_RELATIONS_BY_TEACHER: 'ÖĞRENCİ ATAMALARINI TEMİZLE',
    INSTITUTIONAL_RELATIONS_ALL: 'TÜM KURUMSAL ATAMALARI TEMİZLE',
    INSTITUTIONAL_RELATION_BY_ID: 'TEK KURUMSAL ATAMAYI KALDIR',
    INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: 'SEÇİLİ KURUMSAL ATAMALARI KALDIR',
  };
  if (confirmation !== expectedConfirmations[operation]) throw new Error('Confirmation text is invalid.');
  const preview = await previewTeacherStudentRelationCleanup(sessionUserId, operation, options);
  if (!planToken || planToken !== preview.planToken) throw new Error('Preview is stale; request a new preview.');
  const targets = cleanupTargets(await relationsForActor(await requireSupabaseAdminActor(sessionUserId)), operation, options);
  if (targets.length > 0) {
    const {data, error} = await getSupabaseServerClient()
      .from('teacher_student_relations')
      .update({is_active: false, updated_at: new Date().toISOString()})
      .eq('organization_id', preview.organizationId)
      .eq('relation_type', 'INSTITUTIONAL')
      .eq('is_active', true)
      .in('id', targets.map((row) => row.id))
      .select('id');
    if (error) throw new Error('Teacher-student relation cleanup failed.');
    if (!Array.isArray(data) || data.length !== targets.length) {
      throw new Error('Teacher-student relation cleanup could not be verified.');
    }
  }
  return {...preview, cleanedCount: targets.length, residualCount: 0};
}
