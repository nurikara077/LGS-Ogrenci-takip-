import {lgsPortalScope} from './lgsTeacherScope.js';
import type {ClassResourceAssignment} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';

const ASSIGNMENT_COLUMNS =
  'id,organization_id,class_id,resource_id,assigned_by,is_active,assigned_at,created_at,updated_at';

export interface CreateClassResourceAssignmentInput {
  classId: string;
  resourceId: string;
}

type AssignmentRow = {
  id: string;
  organization_id: string;
  class_id: string;
  resource_id: string;
  assigned_by: string | null;
  is_active: boolean;
  assigned_at: string;
  created_at: string;
  updated_at: string;
};

type TenantRecord = {
  id: string;
  organization_id: string;
};

function requiredId(value: string, label: string): string {
  const id = value.trim();
  if (!id) throw new Error(`${label} is required.`);
  return id;
}

function tenantRecord(data: unknown, label: string): TenantRecord {
  if (
    !data
    || typeof data !== 'object'
    || !('id' in data)
    || !('organization_id' in data)
    || typeof data.id !== 'string'
    || typeof data.organization_id !== 'string'
  ) {
    throw new Error(`${label} was not found in the ADMIN's organization.`);
  }
  return {id: data.id, organization_id: data.organization_id};
}

function toClassResourceAssignment(data: unknown): ClassResourceAssignment {
  if (!data || typeof data !== 'object') {
    throw new Error('Supabase returned an invalid class resource assignment.');
  }
  const row = data as Partial<AssignmentRow>;
  if (
    typeof row.id !== 'string'
    || typeof row.organization_id !== 'string'
    || typeof row.class_id !== 'string'
    || typeof row.resource_id !== 'string'
    || (row.assigned_by !== null && typeof row.assigned_by !== 'string')
    || typeof row.is_active !== 'boolean'
    || typeof row.assigned_at !== 'string'
    || typeof row.created_at !== 'string'
    || typeof row.updated_at !== 'string'
  ) {
    throw new Error('Supabase returned an invalid class resource assignment.');
  }

  return {
    id: row.id,
    organizationId: row.organization_id,
    classId: row.class_id,
    resourceId: row.resource_id,
    assignedBy: row.assigned_by,
    isActive: row.is_active,
    assignedAt: row.assigned_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function throwDatabaseError(error: unknown, operation: string): never {
  if (
    error
    && typeof error === 'object'
    && 'code' in error
    && error.code === '23505'
  ) {
    throw new Error('An active assignment already exists for this class and resource.');
  }
  throw new Error(`Class resource assignment ${operation} failed.`);
}

function logClassResourceAssignmentFailure(
  stage: 'actor_lookup' | 'student_lookup' | 'class_lookup' | 'resource_lookup' | 'assignment_insert' | 'assignment_list',
  error: unknown,
): void {
  const diagnostic: Record<string, unknown> = {
    event: 'SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED',
    stage,
  };
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    for (const key of ['code', 'message', 'details', 'hint', 'status']) {
      if (key in record && (typeof record[key] === 'string' || typeof record[key] === 'number')) {
        diagnostic[key] = record[key];
      }
    }
  }
  console.error('SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED', diagnostic);
}

export async function listClassResourceAssignments(
  sessionUserId: string,
): Promise<ClassResourceAssignment[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') {
    const supabase = getSupabaseServerClient();
    const {data: student, error: studentError} = await lgsPortalScope(supabase
      .from('students')
      .select('id,organization_id,user_id,class_id,is_active'))
      .eq('user_id', actor.id)
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .maybeSingle();
    if (studentError) {
      logClassResourceAssignmentFailure('student_lookup', studentError);
      throwDatabaseError(studentError, 'list');
    }
    if (
      !student
      || typeof student !== 'object'
      || !('id' in student)
      || !('organization_id' in student)
      || !('user_id' in student)
      || !('class_id' in student)
      || !('is_active' in student)
      || student.organization_id !== actor.organizationId
      || student.user_id !== actor.id
      || student.is_active !== true
      || typeof student.class_id !== 'string'
      || !student.class_id
    ) {
      return [];
    }

    const {data, error} = await supabase
      .from('class_resource_assignments')
      .select(ASSIGNMENT_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .eq('class_id', student.class_id)
      .eq('is_active', true);
    if (error) {
      logClassResourceAssignmentFailure('assignment_list', error);
      throwDatabaseError(error, 'list');
    }
    if (!Array.isArray(data)) {
      throw new Error('Supabase returned an invalid class resource assignment list.');
    }
    return data.map(toClassResourceAssignment);
  }

  const supabase = getSupabaseServerClient();
  if (actor.role === 'TEACHER') {
    const relations = await teacherClassRelationsForTeacherRead(actor);
    const relationClassIds = Array.from(new Set(relations.map((relation) => relation.classId)));
    if (relationClassIds.length === 0) return [];

    const {data, error} = await supabase
      .from('class_resource_assignments')
      .select(ASSIGNMENT_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('class_id', relationClassIds);

    if (error) {
      logClassResourceAssignmentFailure('assignment_list', error);
      throwDatabaseError(error, 'list');
    }
    if (!Array.isArray(data)) {
      throw new Error('Supabase returned an invalid class resource assignment list.');
    }
    return data.map(toClassResourceAssignment);
  }

  const {data, error} = await supabase
    .from('class_resource_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true);

  if (error) {
    logClassResourceAssignmentFailure('assignment_list', error);
    throwDatabaseError(error, 'list');
  }
  if (!Array.isArray(data)) {
    throw new Error('Supabase returned an invalid class resource assignment list.');
  }
  return data.map(toClassResourceAssignment);
}

export async function createClassResourceAssignment(
  sessionUserId: string,
  input: CreateClassResourceAssignmentInput,
): Promise<ClassResourceAssignment> {
  let actor;
  try {
    actor = await requireSupabaseAdminActor(sessionUserId);
  } catch (error) {
    logClassResourceAssignmentFailure('actor_lookup', error);
    throw error;
  }
  const classId = requiredId(input.classId, 'classId');
  const resourceId = requiredId(input.resourceId, 'resourceId');
  const supabase = getSupabaseServerClient();

  let classRecord: TenantRecord;
  try {
    const classResult = await supabase
      .from('classes')
      .select('id,organization_id,is_active')
      .eq('id', classId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (classResult.error) throw new Error('Class lookup failed.');
    classRecord = tenantRecord(classResult.data, 'Class');
    if (classRecord.id !== classId || classRecord.organization_id !== actor.organizationId) {
      throw new Error("Class was not found in the ADMIN's organization.");
    }
    if (classResult.data.is_active !== true) {
      throw new Error('Inactive classes cannot receive resource assignments.');
    }
  } catch (error) {
    logClassResourceAssignmentFailure('class_lookup', error);
    throw error;
  }

  let resourceRecord: TenantRecord;
  try {
    const resourceResult = await supabase
      .from('resources')
      .select('id,organization_id,is_archived,is_deleted')
      .eq('id', resourceId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (resourceResult.error) {
      logClassResourceAssignmentFailure('resource_lookup', resourceResult.error);
      throw new Error('Resource lookup failed.');
    }
    resourceRecord = tenantRecord(resourceResult.data, 'Resource');
    if (resourceRecord.id !== resourceId || resourceRecord.organization_id !== actor.organizationId) {
      throw new Error("Resource was not found in the ADMIN's organization.");
    }
    if (resourceResult.data.is_archived !== false || resourceResult.data.is_deleted !== false) {
      throw new Error('Inactive or deleted resources cannot be assigned.');
    }
  } catch (error) {
    logClassResourceAssignmentFailure('resource_lookup', error);
    throw error;
  }

  try {
    const {data, error} = await supabase
      .from('class_resource_assignments')
      .insert({
        id: `cra-${crypto.randomUUID()}`,
        organization_id: actor.organizationId,
        class_id: classRecord.id,
        resource_id: resourceRecord.id,
        assigned_by: actor.id,
        is_active: true,
      })
      .select(ASSIGNMENT_COLUMNS)
      .single();

    if (error) {
      logClassResourceAssignmentFailure('assignment_insert', error);
      throwDatabaseError(error, 'create');
    }
    return toClassResourceAssignment(data);
  } catch (error) {
    logClassResourceAssignmentFailure('assignment_insert', error);
    throw error;
  }
}

export async function deactivateClassResourceAssignment(
  sessionUserId: string,
  assignmentId: string,
): Promise<ClassResourceAssignment> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = requiredId(assignmentId, 'assignmentId');
  const {data, error} = await getSupabaseServerClient()
    .from('class_resource_assignments')
    .update({
      is_active: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .select(ASSIGNMENT_COLUMNS)
    .maybeSingle();

  if (error) throwDatabaseError(error, 'deactivate');
  if (!data) {
    throw new Error('Active class resource assignment was not found in the ADMIN’s organization.');
  }
  return toClassResourceAssignment(data);
}
