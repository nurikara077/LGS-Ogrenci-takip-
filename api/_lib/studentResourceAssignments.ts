import type {StudentResource, StudentResourceBatchResult} from '../../src/types.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

const ASSIGNMENT_COLUMNS =
  'id,organization_id,student_id,resource_id,teacher_id,assigned_by,is_active,assigned_start_page,assigned_end_page,target_date,daily_question_target,description,status,assigned_at,created_at,updated_at';
const STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT = 'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED';

type StudentResourceAssignmentFailureStage =
  | 'student_profile_lookup'
  | 'resource_lookup'
  | 'student_user_lookup'
  | 'assignment_lookup'
  | 'assignment_insert'
  | 'assignment_retry_lookup'
  | 'assignment_retry_insert';

export type CreateStudentResourceBatchInput = {
  resourceId: string;
  studentIds: string[];
  assignment: {
    assignedStartPage: number;
    assignedEndPage: number;
    targetDate?: string;
    dailyQuestionTarget?: number;
    description?: string;
  };
};

type AssignmentRow = {
  id: string;
  organization_id: string;
  student_id: string;
  resource_id: string;
  teacher_id: string | null;
  assigned_by: string | null;
  is_active: boolean;
  assigned_start_page: number;
  assigned_end_page: number;
  target_date: string | null;
  daily_question_target: number | null;
  description: string | null;
  status: StudentResource['status'];
  assigned_at: string;
  created_at: string;
  updated_at: string;
};

type InsertRow = Omit<AssignmentRow, 'created_at' | 'updated_at'>;

type StudentRecord = {
  id: string;
  organization_id: string;
  user_id: string;
  is_active: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isAssignmentRow(value: unknown): value is AssignmentRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.organization_id === 'string'
    && typeof value.student_id === 'string'
    && typeof value.resource_id === 'string'
    && (value.teacher_id === null || typeof value.teacher_id === 'string')
    && (value.assigned_by === null || typeof value.assigned_by === 'string')
    && typeof value.is_active === 'boolean'
    && typeof value.assigned_start_page === 'number'
    && typeof value.assigned_end_page === 'number'
    && (value.target_date === null || typeof value.target_date === 'string')
    && (value.daily_question_target === null || typeof value.daily_question_target === 'number')
    && (value.description === null || typeof value.description === 'string')
    && (value.status === 'ACTIVE' || value.status === 'COMPLETED' || value.status === 'PAUSED')
    && typeof value.assigned_at === 'string'
    && typeof value.created_at === 'string'
    && typeof value.updated_at === 'string';
}

function requiredId(value: string, label: string): string {
  const id = value.trim();
  if (!id) throw new Error(`${label} is required.`);
  return id;
}

function optionalText(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  return value.trim() || null;
}

function optionalInteger(value: unknown, label: string, minimum: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum) {
    throw new Error(`${label} must be a valid integer.`);
  }
  return value;
}

function optionalDate(value: unknown): string | null {
  const date = optionalText(value, 'targetDate');
  if (date === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('targetDate must be a calendar date.');
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('targetDate must be a calendar date.');
  }
  return date;
}

function toStudentResource(value: unknown): StudentResource {
  if (!isAssignmentRow(value)) {
    throw new Error('Supabase returned an invalid student resource assignment.');
  }

  return {
    id: value.id,
    organizationId: value.organization_id,
    studentId: value.student_id,
    resourceId: value.resource_id,
    teacherId: value.teacher_id,
    assignedBy: value.assigned_by,
    isActive: value.is_active,
    assignedStartPage: value.assigned_start_page,
    assignedEndPage: value.assigned_end_page,
    targetDate: value.target_date ?? undefined,
    dailyQuestionTarget: value.daily_question_target ?? undefined,
    description: value.description ?? undefined,
    status: value.status,
    assignedAt: value.assigned_at,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return isRecord(error) && error.code === '23505';
}

function logStudentResourceAssignmentFailure(
  stage: StudentResourceAssignmentFailureStage,
  error: unknown,
): void {
  const diagnostic: Record<string, string | number> = {
    event: STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT,
    stage,
  };
  if (isRecord(error)) {
    for (const key of ['code', 'message', 'details', 'hint', 'status']) {
      const value = error[key];
      if (typeof value === 'string' || typeof value === 'number') {
        diagnostic[key] = value;
      }
    }
  }
  console.error(STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT, diagnostic);
}

async function readActiveAssignments(
  organizationId: string,
  resourceId: string,
  studentIds: string[],
  stage: 'assignment_lookup' | 'assignment_retry_lookup' = 'assignment_lookup',
): Promise<StudentResource[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('resource_id', resourceId)
    .eq('is_active', true)
    .in('student_id', studentIds);

  if (error) {
    logStudentResourceAssignmentFailure(stage, error);
    throw new Error('Student resource assignment lookup failed.');
  }
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid student resource assignment list.');
  return data.map(toStudentResource);
}

async function insertAssignments(
  rows: InsertRow[],
  stage: 'assignment_insert' | 'assignment_retry_insert',
): Promise<StudentResource[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .insert(rows)
    .select(ASSIGNMENT_COLUMNS);

  if (error) {
    logStudentResourceAssignmentFailure(stage, error);
    throw error;
  }
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid created student resource assignment list.');
  return data.map(toStudentResource);
}

export async function createStudentResourceBatch(
  sessionUserId: string,
  input: CreateStudentResourceBatchInput,
): Promise<StudentResourceBatchResult> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const resourceId = requiredId(input.resourceId, 'resourceId');
  const studentIds = Array.from(new Set(input.studentIds.map((id) => requiredId(id, 'studentId'))));
  if (studentIds.length === 0) throw new Error('At least one studentId is required.');

  const startPage = optionalInteger(input.assignment.assignedStartPage, 'assignedStartPage', 1);
  const endPage = optionalInteger(input.assignment.assignedEndPage, 'assignedEndPage', 1);
  if (startPage === null || endPage === null || endPage < startPage) {
    throw new Error('A valid assigned page range is required.');
  }
  const targetDate = optionalDate(input.assignment.targetDate);
  const dailyQuestionTarget = optionalInteger(input.assignment.dailyQuestionTarget, 'dailyQuestionTarget', 0);
  const description = optionalText(input.assignment.description, 'description');
  const supabase = getSupabaseServerClient();

  const [profileResult, resourceResult] = await Promise.all([
    supabase
      .from('students')
      .select('id,organization_id,user_id,is_active')
      .eq('organization_id', actor.organizationId)
      .in('id', studentIds),
    supabase
      .from('resources')
      .select('id,organization_id,is_archived,is_deleted')
      .eq('id', resourceId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle(),
  ]);

  if (profileResult.error) {
    logStudentResourceAssignmentFailure('student_profile_lookup', profileResult.error);
    throw new Error('Student profile lookup failed.');
  }
  if (!Array.isArray(profileResult.data)) throw new Error('Supabase returned an invalid student profile list.');
  const studentRows = profileResult.data.filter((row: unknown): row is StudentRecord =>
    isRecord(row)
      && typeof row.id === 'string'
      && typeof row.organization_id === 'string'
      && typeof row.user_id === 'string'
      && typeof row.is_active === 'boolean');
  const studentById = new Map(studentRows.map((row) => [row.id, row]));
  if (studentIds.some((id) => {
    const student = studentById.get(id);
    return !student || student.organization_id !== actor.organizationId || student.is_active !== true;
  })) {
    throw new Error("Student was not found in the ADMIN's organization.");
  }

  if (resourceResult.error) {
    logStudentResourceAssignmentFailure('resource_lookup', resourceResult.error);
    throw new Error('Resource lookup failed.');
  }
  const resource = resourceResult.data;
  if (!isRecord(resource)
    || resource.id !== resourceId
    || resource.organization_id !== actor.organizationId) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (resource.is_archived !== false || resource.is_deleted !== false) {
    throw new Error('Inactive or deleted resources cannot be assigned.');
  }

  const userIds = Array.from(new Set(studentRows.map((row) => row.user_id)));
  const {data: users, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,role')
    .eq('organization_id', actor.organizationId)
    .eq('role', 'STUDENT')
    .in('id', userIds);
  if (userError) {
    logStudentResourceAssignmentFailure('student_user_lookup', userError);
    throw new Error('Student account lookup failed.');
  }
  if (!Array.isArray(users)) throw new Error('Supabase returned an invalid student account list.');
  const tenantStudentUserIds = new Set(users
    .filter((row: unknown) => isRecord(row)
      && typeof row.id === 'string'
      && row.organization_id === actor.organizationId
      && row.role === 'STUDENT')
    .map((row: {id: string}) => row.id));
  if (studentRows.some((row) => !tenantStudentUserIds.has(row.user_id))) {
    throw new Error("Student was not found in the ADMIN's organization.");
  }

  const existing = await readActiveAssignments(actor.organizationId, resourceId, studentIds);
  const existingByStudentId = new Map(existing.map((assignment) => [assignment.studentId, assignment]));
  const assignedAt = new Date().toISOString();
  let pendingRows: InsertRow[] = studentIds
    .filter((studentId) => !existingByStudentId.has(studentId))
    .map((studentId) => ({
      id: crypto.randomUUID(),
      organization_id: actor.organizationId,
      student_id: studentId,
      resource_id: resourceId,
      teacher_id: null,
      assigned_by: actor.id,
      is_active: true,
      assigned_start_page: startPage,
      assigned_end_page: endPage,
      target_date: targetDate,
      daily_question_target: dailyQuestionTarget,
      description,
      status: 'ACTIVE',
      assigned_at: assignedAt,
    }));

  let createdAssignments: StudentResource[] = [];
  if (pendingRows.length > 0) {
    try {
      createdAssignments = await insertAssignments(pendingRows, 'assignment_insert');
    } catch (error) {
      if (!isUniqueViolation(error)) throw new Error('Student resource assignment create failed.');

      const concurrentAssignments = await readActiveAssignments(
        actor.organizationId,
        resourceId,
        studentIds,
        'assignment_retry_lookup',
      );
      concurrentAssignments.forEach((assignment) => existingByStudentId.set(assignment.studentId, assignment));
      pendingRows = pendingRows.filter((row) => !existingByStudentId.has(row.student_id));
      if (pendingRows.length > 0) {
        try {
          createdAssignments = await insertAssignments(pendingRows, 'assignment_retry_insert');
        } catch (retryError) {
          if (!isUniqueViolation(retryError)) throw new Error('Student resource assignment create failed.');
          const latestAssignments = await readActiveAssignments(
            actor.organizationId,
            resourceId,
            studentIds,
            'assignment_retry_lookup',
          );
          latestAssignments.forEach((assignment) => existingByStudentId.set(assignment.studentId, assignment));
          if (pendingRows.some((row) => !existingByStudentId.has(row.student_id))) {
            throw new Error('Student resource assignment create failed.');
          }
        }
      }
    }
  }

  const createdByStudentId = new Map(createdAssignments.map((assignment) => [assignment.studentId, assignment]));
  const skippedAssignments = studentIds
    .filter((studentId) => existingByStudentId.has(studentId) && !createdByStudentId.has(studentId))
    .map((studentId) => existingByStudentId.get(studentId)!);
  return {
    createdStudentIds: createdAssignments.map((assignment) => assignment.studentId),
    skippedStudentIds: skippedAssignments.map((assignment) => assignment.studentId),
    createdCount: createdAssignments.length,
    skippedCount: skippedAssignments.length,
    createdAssignments,
    skippedAssignments,
  };
}
