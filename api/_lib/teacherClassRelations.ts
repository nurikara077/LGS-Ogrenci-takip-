import type {TeacherClassRelation} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

type RelationRow = {
  id: string;
  organization_id: string;
  is_active: boolean;
  teacher_id: string;
  class_id: string;
  subject_id: string;
  created_at: string;
};

function requiredId(value: string, label: string): string {
  const id = value.trim();
  if (!id) throw new Error(`${label} is required.`);
  return id;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const RELATION_COLUMNS = 'id,organization_id,teacher_id,class_id,subject_id,is_active,created_at';

function toRelation(data: unknown): TeacherClassRelation {
  if (!isRecord(data)
    || typeof data.id !== 'string'
    || typeof data.organization_id !== 'string'
    || typeof data.is_active !== 'boolean'
    || typeof data.teacher_id !== 'string'
    || typeof data.class_id !== 'string'
    || typeof data.subject_id !== 'string'
    || typeof data.created_at !== 'string') {
    throw new Error('Supabase returned an invalid teacher class relation.');
  }
  return {
    id: data.id,
    teacherId: data.teacher_id,
    classId: data.class_id,
    subjectId: data.subject_id,
    organizationId: data.organization_id,
    isActive: data.is_active,
    createdAt: data.created_at,
  };
}

async function activeRelationsForTeacher(actor: SupabaseActor): Promise<TeacherClassRelation[]> {
  const supabase = getSupabaseServerClient();
  const {data: teacher, error: teacherError} = await supabase
    .from('teachers')
    .select('id')
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (teacherError) throw new Error('Teacher lookup failed.');
  if (!isRecord(teacher) || typeof teacher.id !== 'string') return [];

  const {data: relations, error: relationError} = await supabase
    .from('teacher_class_relations')
    .select(RELATION_COLUMNS)
    .eq('teacher_id', teacher.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true);
  if (relationError) throw new Error('Teacher class relation lookup failed.');
  if (!Array.isArray(relations)) throw new Error('Supabase returned an invalid teacher class relation list.');
  if (relations.length === 0) return [];

  const relationRows = relations.filter((row): row is RelationRow =>
    isRecord(row)
    && typeof row.id === 'string'
    && typeof row.teacher_id === 'string'
    && row.teacher_id === teacher.id && row.is_active === true
    && typeof row.class_id === 'string'
    && typeof row.subject_id === 'string'
    && typeof row.created_at === 'string'
    && row.organization_id === actor.organizationId
    && typeof row.is_active === 'boolean'
  );
  const classIds = Array.from(new Set(relationRows.map((row) => row.class_id)));
  if (classIds.length === 0) return [];

  const {data: classes, error: classError} = await supabase
    .from('classes')
    .select('id')
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .in('id', classIds);
  if (classError) throw new Error('Active teacher class lookup failed.');
  if (!Array.isArray(classes)) throw new Error('Supabase returned an invalid active class list.');

  const activeClassIds = new Set<string>();
  classes.forEach((row: unknown) => {
    if (isRecord(row) && typeof row.id === 'string') activeClassIds.add(row.id);
  });
  return relationRows
    .filter((row) => activeClassIds.has(row.class_id))
    .map((row) => toRelation(row));
}

async function allRelationsForAdmin(actor: SupabaseActor): Promise<TeacherClassRelation[]> {
  const supabase = getSupabaseServerClient();
  const {data: classes, error: classError} = await supabase
    .from('classes')
    .select('id')
    .eq('organization_id', actor.organizationId);
  if (classError) throw new Error('ADMIN class lookup failed.');
  if (!Array.isArray(classes)) throw new Error('Supabase returned an invalid ADMIN class list.');
  const classIds = Array.from(new Set(classes
    .filter((row: unknown) => isRecord(row) && typeof row.id === 'string')
    .map((row: {id: string}) => row.id)));
  if (classIds.length === 0) return [];

  const {data: relations, error: relationError} = await supabase
    .from('teacher_class_relations')
    .select(RELATION_COLUMNS)
    .in('class_id', classIds)
    .eq('organization_id', actor.organizationId);
  if (relationError) throw new Error('ADMIN teacher class relation lookup failed.');
  if (!Array.isArray(relations)) throw new Error('Supabase returned an invalid ADMIN teacher class relation list.');
  const relationRows = relations.filter((row): row is RelationRow =>
    isRecord(row)
    && typeof row.id === 'string'
    && typeof row.teacher_id === 'string'
    && typeof row.class_id === 'string'
    && typeof row.subject_id === 'string'
    && typeof row.created_at === 'string'
    && row.organization_id === actor.organizationId
    && typeof row.is_active === 'boolean'
    && classIds.includes(row.class_id)
  );
  const teacherIds = Array.from(new Set(relationRows.map((row) => row.teacher_id)));
  if (teacherIds.length === 0) return [];

  const {data: profiles, error: profileError} = await supabase
    .from('teachers')
    .select('id,user_id')
    .eq('organization_id', actor.organizationId)
    .in('id', teacherIds);
  if (profileError) throw new Error('ADMIN teacher lookup failed.');
  if (!Array.isArray(profiles)) throw new Error('Supabase returned an invalid ADMIN teacher list.');
  const userIds = profiles
    .filter((row: unknown) => isRecord(row) && typeof row.id === 'string' && typeof row.user_id === 'string')
    .map((row: {id: string; user_id: string}) => ({profileId: row.id, userId: row.user_id}));
  if (userIds.length === 0) throw new Error('ADMIN relation teachers were not found.');

  const {data: users, error: userError} = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', actor.organizationId)
    .eq('role', 'TEACHER')
    .in('id', userIds.map((item) => item.userId));
  if (userError) throw new Error('ADMIN teacher account lookup failed.');
  if (!Array.isArray(users)) throw new Error('Supabase returned an invalid ADMIN teacher account list.');
  const organizationTeacherIds = new Set(users
    .filter((row: unknown) => isRecord(row) && typeof row.id === 'string')
    .map((row: {id: string}) => row.id));
  const organizationProfileIds = new Set(userIds
    .filter((item) => organizationTeacherIds.has(item.userId))
    .map((item) => item.profileId));
  return relationRows
    .filter((row) => organizationProfileIds.has(row.teacher_id))
    .map((row) => toRelation(row));
}

export async function listAuthorizedTeacherClassRelations(
  sessionUserId: string,
): Promise<TeacherClassRelation[] | undefined> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'TEACHER') return activeRelationsForTeacher(actor);
  if (actor.role === 'ADMIN') return allRelationsForAdmin(actor);
  return undefined;
}

export interface CreateTeacherClassRelationInput {
  teacherId: string;
  classId: string;
  subjectId: string;
}

export async function createTeacherClassRelation(
  sessionUserId: string,
  input: CreateTeacherClassRelationInput,
): Promise<TeacherClassRelation> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const teacherId = requiredId(input.teacherId, 'teacherId');
  const classId = requiredId(input.classId, 'classId');
  const subjectId = requiredId(input.subjectId, 'subjectId');
  const supabase = getSupabaseServerClient();

  const {data: profile, error: profileError} = await supabase
    .from('teachers')
    .select('id,user_id,organization_id,branch_subject_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (profileError) throw new Error('Teacher lookup failed.');
  if (!isRecord(profile)
    || profile.id !== teacherId
    || typeof profile.user_id !== 'string'
    || profile.organization_id !== actor.organizationId
    || profile.is_active !== true
    || typeof profile.branch_subject_id !== 'string') {
    throw new Error('Active teacher was not found in the ADMIN organization.');
  }

  const {data: teacherUser, error: teacherUserError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherUserError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(teacherUser)
    || teacherUser.role !== 'TEACHER'
    || teacherUser.is_active !== true
    || teacherUser.organization_id !== actor.organizationId) {
    throw new Error('Active teacher was not found in the ADMIN organization.');
  }
  if (profile.branch_subject_id !== subjectId) {
    throw new Error('Teacher can only be assigned to their profile subject.');
  }

  const {data: subject, error: subjectError} = await supabase
    .from('subjects')
    .select('id,organization_id,is_active')
    .eq('id', subjectId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (subjectError) throw new Error('Subject lookup failed.');
  if (!isRecord(subject) || subject.id !== subjectId
    || subject.organization_id !== actor.organizationId || subject.is_active !== true) {
    throw new Error('Active subject was not found in the ADMIN organization.');
  }

  const {data: classRecord, error: classError} = await supabase
    .from('classes')
    .select('id,organization_id,is_active')
    .eq('id', classId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (classError) throw new Error('Class lookup failed.');
  if (!isRecord(classRecord)
    || classRecord.id !== classId
    || classRecord.organization_id !== actor.organizationId) {
    throw new Error('Class was not found in the ADMIN organization.');
  }
  if (classRecord.is_active !== true) throw new Error('Inactive classes cannot receive teacher assignments.');

  const relationId = crypto.randomUUID();
  const {error} = await supabase
    .from('teacher_class_relations')
    .insert({
      id: relationId,
      organization_id: actor.organizationId,
      is_active: true,
      teacher_id: profile.id,
      class_id: classId,
      subject_id: subjectId,
    })
    .select(RELATION_COLUMNS)
    .single();
  if (error) {
    if (isRecord(error) && error.code === '23505') {
      throw new Error('Teacher is already assigned to this class and subject.');
    }
    throw new Error('Teacher class relation create failed.');
  }
  const {data: persisted, error: readBackError} = await supabase
    .from('teacher_class_relations')
    .select(RELATION_COLUMNS)
    .eq('id', relationId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (readBackError || !isRecord(persisted)
    || persisted.id !== relationId
    || persisted.organization_id !== actor.organizationId
    || persisted.teacher_id !== teacherId
    || persisted.class_id !== classId
    || persisted.subject_id !== subjectId
    || persisted.is_active !== true) {
    throw new Error('Teacher class relation read-back verification failed.');
  }
  return toRelation(persisted);
}

export async function deleteTeacherClassRelation(
  sessionUserId: string,
  relationIdInput: string,
): Promise<TeacherClassRelation> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const relationId = requiredId(relationIdInput, 'relationId');
  const supabase = getSupabaseServerClient();

  const {data: relation, error: relationError} = await supabase
    .from('teacher_class_relations')
    .select(RELATION_COLUMNS)
    .eq('id', relationId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (relationError) throw new Error('Teacher class relation lookup failed.');
  if (!isRecord(relation)
    || relation.id !== relationId
    || relation.organization_id !== actor.organizationId
    || typeof relation.teacher_id !== 'string'
    || typeof relation.class_id !== 'string') {
    throw new Error('Teacher class relation was not found in the ADMIN organization.');
  }
  const existingRelation = toRelation(relation);

  const {data: teacherProfile, error: profileError} = await supabase
    .from('teachers')
    .select('id,user_id,organization_id')
    .eq('id', existingRelation.teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (profileError) throw new Error('Teacher lookup failed.');
  if (!isRecord(teacherProfile)
    || teacherProfile.id !== existingRelation.teacherId
    || typeof teacherProfile.user_id !== 'string'
    || teacherProfile.organization_id !== actor.organizationId) {
    throw new Error('Teacher class relation was not found in the ADMIN organization.');
  }

  const {data: teacherUser, error: teacherUserError} = await supabase
    .from('users')
    .select('id,organization_id,role')
    .eq('id', teacherProfile.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherUserError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(teacherUser)
    || teacherUser.role !== 'TEACHER'
    || teacherUser.organization_id !== actor.organizationId) {
    throw new Error('Teacher class relation was not found in the ADMIN organization.');
  }

  const {data: classRecord, error: classError} = await supabase
    .from('classes')
    .select('id,organization_id')
    .eq('id', existingRelation.classId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (classError) throw new Error('Class lookup failed.');
  if (!isRecord(classRecord)
    || classRecord.id !== existingRelation.classId
    || classRecord.organization_id !== actor.organizationId) {
    throw new Error('Teacher class relation was not found in the ADMIN organization.');
  }

  const {data: subject, error: subjectError} = await supabase
    .from('subjects')
    .select('id,organization_id')
    .eq('id', existingRelation.subjectId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (subjectError || !isRecord(subject)
    || subject.id !== existingRelation.subjectId || subject.organization_id !== actor.organizationId) {
    throw new Error('Subject was not found in the ADMIN organization.');
  }

  const {data: deleted, error: deleteError} = await supabase
    .from('teacher_class_relations')
    .delete()
    .eq('id', relationId)
    .eq('organization_id', actor.organizationId)
    .eq('teacher_id', existingRelation.teacherId)
    .eq('class_id', existingRelation.classId)
    .eq('subject_id', existingRelation.subjectId)
    .select(RELATION_COLUMNS)
    .maybeSingle();
  if (deleteError) throw new Error('Teacher class relation delete failed.');
  if (!deleted) throw new Error('Teacher class relation was not found in the ADMIN organization.');
  return toRelation(deleted);
}

export async function teacherClassRelationsForTeacherRead(
  actor: SupabaseActor,
): Promise<TeacherClassRelation[]> {
  if (actor.role !== 'TEACHER') return [];
  return activeRelationsForTeacher(actor);
}
