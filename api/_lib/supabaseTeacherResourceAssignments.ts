import {lgsTeacherScope} from './lgsTeacherScope.js';
import type {TeacherResource} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

const PAGE_SIZE = 500;
const ASSIGNMENT_COLUMNS =
  'id,organization_id,teacher_id,resource_id,assigned_by,is_active,assigned_at,created_at,updated_at';

type AssignmentRow = {
  id: string;
  organization_id: string;
  teacher_id: string;
  resource_id: string;
  assigned_by: string | null;
  is_active: boolean;
  assigned_at: string;
  created_at: string;
  updated_at: string;
};

export type TeacherResourceAssignmentInput = {
  teacherId: string;
  resourceId: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function requiredId(value: string, label: string): string {
  const id = value.trim();
  if (!id) throw new Error(`${label} is required.`);
  return id;
}

function toTeacherResource(value: unknown): TeacherResource {
  if (!isRecord(value)) {
    throw new Error('Supabase returned an invalid teacher resource assignment.');
  }
  const {
    id,
    organization_id: organizationId,
    teacher_id: teacherId,
    resource_id: resourceId,
    assigned_by: assignedBy,
    is_active: isActive,
    assigned_at: assignedAt,
    created_at: createdAt,
    updated_at: updatedAt,
  } = value;
  if (
    typeof id !== 'string'
    || typeof organizationId !== 'string'
    || typeof teacherId !== 'string'
    || typeof resourceId !== 'string'
    || !isNullableString(assignedBy)
    || typeof isActive !== 'boolean'
    || typeof assignedAt !== 'string'
    || typeof createdAt !== 'string'
    || typeof updatedAt !== 'string'
  ) {
    throw new Error('Supabase returned an invalid teacher resource assignment.');
  }

  return {
    id,
    organizationId,
    institutionId: organizationId,
    teacherId,
    resourceId,
    assignedBy,
    isActive,
    assignedAt,
    createdAt,
    updatedAt,
  };
}

async function teacherIdsForActor(actor: SupabaseActor): Promise<string[]> {
  const {data, error} = await lgsTeacherScope(getSupabaseServerClient()
    .from('teachers')
    .select('id'))
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id);
  if (error) throw new Error('Teacher resource assignment teacher scope lookup failed.');
  if (!Array.isArray(data) || !data.every((row: unknown) => isRecord(row) && typeof row.id === 'string')) {
    throw new Error('Supabase returned an invalid teacher scope.');
  }
  return Array.from(new Set(data.map((row: {id: string}) => row.id)));
}

export async function listTeacherResourceAssignments(sessionUserId: string): Promise<TeacherResource[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') return [];

  let teacherIds: string[] | undefined;
  if (actor.role === 'TEACHER') {
    teacherIds = await teacherIdsForActor(actor);
    if (teacherIds.length === 0) return [];
  }

  const rows: TeacherResource[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('teacher_resource_assignments')
      .select(ASSIGNMENT_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .order('created_at')
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (teacherIds) query = query.in('teacher_id', teacherIds);

    const {data, error} = await query;
    if (error) throw new Error('Teacher resource assignments read failed.');
    if (!Array.isArray(data)) {
      throw new Error('Supabase returned an invalid teacher resource assignment list.');
    }
    rows.push(...data.map(toTeacherResource));
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function validateAssignmentTargets(
  actor: SupabaseActor,
  teacherId: string,
  resourceId: string,
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const teacherResult = await supabase
    .from('teachers')
    .select('id,organization_id,branch_subject_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherResult.error) throw new Error('Teacher lookup failed.');
  if (
    !isRecord(teacherResult.data)
    || teacherResult.data.id !== teacherId
    || teacherResult.data.organization_id !== actor.organizationId
  ) {
    throw new Error("Teacher was not found in the ADMIN's organization.");
  }
  if (teacherResult.data.is_active === false) throw new Error('Inactive teachers cannot receive resource assignments.');

  const resourceResult = await supabase
    .from('resources')
    .select('id,organization_id,subject_id,is_archived,is_deleted')
    .eq('id', resourceId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (resourceResult.error) throw new Error('Resource lookup failed.');
  if (
    !isRecord(resourceResult.data)
    || resourceResult.data.id !== resourceId
    || resourceResult.data.organization_id !== actor.organizationId
  ) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (resourceResult.data.is_archived === true || resourceResult.data.is_deleted === true) {
    throw new Error('Archived or deleted resources cannot be assigned.');
  }
  const branchSubjectId = teacherResult.data.branch_subject_id;
  const resourceSubjectId = resourceResult.data.subject_id;
  if (
    typeof branchSubjectId === 'string'
    && branchSubjectId
    && typeof resourceSubjectId === 'string'
    && resourceSubjectId
    && branchSubjectId !== resourceSubjectId
  ) {
    throw new Error('A resource can only be assigned to a teacher in its subject.');
  }
}

export async function assignTeacherResource(
  sessionUserId: string,
  input: TeacherResourceAssignmentInput,
): Promise<TeacherResource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const teacherId = requiredId(input.teacherId, 'teacherId');
  const resourceId = requiredId(input.resourceId, 'resourceId');
  await validateAssignmentTargets(actor, teacherId, resourceId);

  const supabase = getSupabaseServerClient();
  const existing = await supabase
    .from('teacher_resource_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('organization_id', actor.organizationId)
    .eq('teacher_id', teacherId)
    .eq('resource_id', resourceId)
    .order('created_at')
    .order('id')
    .limit(1)
    .maybeSingle();
  if (existing.error) throw new Error('Teacher resource assignment lookup failed.');

  if (existing.data) {
    if (!isRecord(existing.data) || typeof existing.data.id !== 'string') {
      throw new Error('Supabase returned an invalid existing teacher resource assignment.');
    }
    const result = await supabase
      .from('teacher_resource_assignments')
      .update({
        assigned_by: actor.id,
        is_active: true,
        assigned_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.data.id)
      .eq('organization_id', actor.organizationId)
      .select(ASSIGNMENT_COLUMNS)
      .single();
    if (result.error || !result.data) throw new Error('Teacher resource assignment reactivation failed.');
    return toTeacherResource(result.data);
  }

  const result = await supabase
    .from('teacher_resource_assignments')
    .insert({
      id: `tr-${crypto.randomUUID()}`,
      organization_id: actor.organizationId,
      teacher_id: teacherId,
      resource_id: resourceId,
      assigned_by: actor.id,
      is_active: true,
    })
    .select(ASSIGNMENT_COLUMNS)
    .single();
  if (result.error || !result.data) throw new Error('Teacher resource assignment creation failed.');
  return toTeacherResource(result.data);
}

export async function deactivateTeacherResourceAssignment(
  sessionUserId: string,
  assignmentId: string,
): Promise<TeacherResource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = requiredId(assignmentId, 'assignmentId');
  const result = await getSupabaseServerClient()
    .from('teacher_resource_assignments')
    .update({is_active: false, updated_at: new Date().toISOString()})
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .select(ASSIGNMENT_COLUMNS)
    .maybeSingle();
  if (result.error) throw new Error('Teacher resource assignment deactivation failed.');
  if (!result.data) {
    throw new Error('Active teacher resource assignment was not found in the ADMIN organization.');
  }
  return toTeacherResource(result.data);
}

export async function getTeacherResourceAssignment(
  sessionUserId: string,
  assignmentId: string,
): Promise<TeacherResource | null> {
  const id = requiredId(assignmentId, 'assignmentId');
  const rows = await listTeacherResourceAssignments(sessionUserId);
  return rows.find((row) => row.id === id) ?? null;
}
